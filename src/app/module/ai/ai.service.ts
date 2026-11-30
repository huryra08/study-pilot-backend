import { AiFeature, ChatRole } from '../../../generated/prisma/enums'
import { chunkText } from '../../ai/chunker'
import { embedTexts, generateStructured, generateText } from '../../ai/gemini.client'
import {
    SYSTEM,
    chatContext,
    flashcardsPrompt,
    quizPrompt,
    revisionPrompt,
    summaryPrompt,
} from '../../ai/prompts'
import { flashcardsOutputSchema, quizOutputSchema, revisionOutputSchema, summaryOutputSchema } from '../../ai/schemas'
import { topK } from '../../ai/similarity'
import { withAiTracking } from '../../ai/usage'
import { AppError } from '../../errors/AppError'
import { logActivity } from '../../lib/activity'
import { prisma } from '../../lib/prisma'
import { buildMeta, getPagination } from '../../utils/pagination'


const getNote = async (userId: string, noteId: string) => {
    const note = await prisma.note.findFirst({ where: { id: noteId, userId } })
    if (!note) throw new AppError(404, 'Note not found')
    return note
}

// ---------- 1. Summaries ----------
const generateSummary = async (userId: string, noteId: string, style: string) => {
    const note = await getNote(userId, noteId)
    const out = await withAiTracking(userId, AiFeature.SUMMARY, () =>
        generateStructured(SYSTEM.summary, summaryPrompt(note.title, note.content, style), summaryOutputSchema),
    )
    const summary = await prisma.summary.create({
        data: { noteId, style, content: out.summary, keyPoints: out.keyPoints },
    })
    await logActivity(userId, 'AI_SUMMARY', 'Note', noteId)
    return summary
}

const listSummaries = async (userId: string, noteId: string) => {
    await getNote(userId, noteId)
    return prisma.summary.findMany({ where: { noteId }, orderBy: { createdAt: 'desc' } })
}

// ---------- 2. Flashcards ----------
const generateFlashcards = async (userId: string, noteId: string, count: number) => {
    const note = await getNote(userId, noteId)
    const out = await withAiTracking(userId, AiFeature.FLASHCARDS, () =>
        generateStructured(SYSTEM.flashcards, flashcardsPrompt(note.title, note.content, count), flashcardsOutputSchema),
    )
    const cards = out.flashcards.slice(0, count)
    await prisma.flashcard.createMany({
        data: cards.map((c) => ({ front: c.front, back: c.back, noteId, subjectId: note.subjectId, isAiGenerated: true })),
    })
    await logActivity(userId, 'AI_FLASHCARDS', 'Note', noteId, { count: cards.length })
    return prisma.flashcard.findMany({
        where: { noteId, subjectId: note.subjectId },
        orderBy: { createdAt: 'desc' },
        take: cards.length,
    })
}

// ---------- 3. Quiz (structured JSON output) ----------
const generateQuiz = async (userId: string, noteId: string, count: number, difficulty: 'EASY' | 'MEDIUM' | 'HARD') => {
    const note = await getNote(userId, noteId)
    const out = await withAiTracking(userId, AiFeature.QUIZ, () =>
        generateStructured(SYSTEM.quiz, quizPrompt(note.title, note.content, count, difficulty), quizOutputSchema, 0.4),
    )
    const questions = out.questions.slice(0, count)
    const quiz = await prisma.quiz.create({
        data: {
            title: out.title,
            difficulty,
            noteId,
            subjectId: note.subjectId,
            questions: {
                create: questions.map((q, i) => ({
                    position: i + 1,
                    type: q.type,
                    question: q.question,
                    options: q.options,
                    correctIndex: q.correctIndex,
                    explanation: q.explanation,
                })),
            },
        },
        include: { _count: { select: { questions: true } } },
    })
    await logActivity(userId, 'AI_QUIZ', 'Quiz', quiz.id)
    return quiz
}

// ---------- 4. RAG chat with notes ----------
const EMBED_BATCH_NOTES = 5

const ensureEmbedded = async (userId: string, noteIds: string[]) => {
    const pending = await prisma.note.findMany({
        where: { id: { in: noteIds }, userId, isEmbedded: false },
        select: { id: true, content: true },
        take: EMBED_BATCH_NOTES,
    })
    for (const note of pending) {
        const chunks = chunkText(note.content)
        if (!chunks.length) continue
        const vectors = await withAiTracking(userId, AiFeature.EMBEDDING, () => embedTexts(chunks, 'RETRIEVAL_DOCUMENT'))
        await prisma.$transaction([
            prisma.noteChunk.deleteMany({ where: { noteId: note.id } }),
            prisma.noteChunk.createMany({
                data: chunks.map((content, index) => ({ noteId: note.id, index, content, embedding: vectors[index] })),
            }),
            prisma.note.update({ where: { id: note.id }, data: { isEmbedded: true } }),
        ])
    }
}

const chat = async (
    userId: string,
    input: { message: string; sessionId?: string; noteId?: string; subjectId?: string },
) => {
    // Resolve scope: a single note, a whole subject, or everything the user owns.
    let session = input.sessionId
        ? await prisma.chatSession.findFirst({ where: { id: input.sessionId, userId } })
        : null
    if (input.sessionId && !session) throw new AppError(404, 'Chat session not found')

    const noteId = session?.noteId ?? input.noteId
    if (noteId) await getNote(userId, noteId)
    if (input.subjectId) {
        const s = await prisma.subject.findFirst({ where: { id: input.subjectId, userId }, select: { id: true } })
        if (!s) throw new AppError(404, 'Subject not found')
    }

    const notes = await prisma.note.findMany({
        where: { userId, ...(noteId ? { id: noteId } : input.subjectId ? { subjectId: input.subjectId } : {}) },
        select: { id: true, title: true },
        take: 200,
    })
    if (!notes.length) throw new AppError(400, 'Add some notes first so there is something to chat about')

    await ensureEmbedded(userId, notes.map((n) => n.id))

    const [queryVec] = await withAiTracking(userId, AiFeature.EMBEDDING, () => embedTexts([input.message], 'RETRIEVAL_QUERY'))
    const chunks = await prisma.noteChunk.findMany({
        where: { noteId: { in: notes.map((n) => n.id) } },
        select: { id: true, noteId: true, index: true, content: true, embedding: true },
        take: 3000,
    })
    if (!chunks.length) throw new AppError(400, 'These notes have no searchable content yet')

    const best = topK(queryVec, chunks, 5).filter((r) => r.score > 0.2)
    const titleOf = new Map(notes.map((n) => [n.id, n.title]))
    const sources = best.map((r) => ({
        noteId: r.item.noteId,
        noteTitle: titleOf.get(r.item.noteId),
        chunkIndex: r.item.index,
        score: Number(r.score.toFixed(3)),
        preview: r.item.content.slice(0, 160),
    }))

    if (!session) {
        session = await prisma.chatSession.create({
            data: { userId, noteId: noteId ?? null, title: input.message.slice(0, 60) },
        })
    }
    const history = await prisma.chatMessage.findMany({
        where: { sessionId: session.id },
        orderBy: { createdAt: 'desc' },
        take: 6,
    })
    const turns = history
        .reverse()
        .map((m) => ({ role: m.role === ChatRole.USER ? ('user' as const) : ('model' as const), text: m.content }))
    turns.push({
        role: 'user',
        text: `${chatContext(best.map((r) => r.item.content))}\n\nQuestion: ${input.message}`,
    })

    // No relevant context: answer deterministically instead of paying for a guess.
    const answer = best.length
        ? await withAiTracking(userId, AiFeature.CHAT, () => generateText(SYSTEM.chat, turns))
        : "I couldn't find anything about that in your notes."

    await prisma.chatMessage.createMany({
        data: [
            { sessionId: session.id, role: ChatRole.USER, content: input.message },
            { sessionId: session.id, role: ChatRole.ASSISTANT, content: answer, sources },
        ],
    })
    await prisma.chatSession.update({ where: { id: session.id }, data: { updatedAt: new Date() } })
    return { sessionId: session.id, answer, sources }
}

const listSessions = async (userId: string, q: { page: number; limit: number }) => {
    const { page, limit, skip, take } = getPagination(q)
    const [items, total] = await prisma.$transaction([
        prisma.chatSession.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, skip, take }),
        prisma.chatSession.count({ where: { userId } }),
    ])
    return { items, meta: buildMeta(page, limit, total) }
}

const getSession = async (userId: string, id: string) => {
    const session = await prisma.chatSession.findFirst({
        where: { id, userId },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
    })
    if (!session) throw new AppError(404, 'Chat session not found')
    return session
}

const deleteSession = async (userId: string, id: string) => {
    await getSession(userId, id)
    await prisma.chatSession.delete({ where: { id } })
}

// ---------- 5. Revision plan (multi-step: read notes -> plan -> validate -> persist) ----------
const toDateKey = (d: Date) => d.toISOString().slice(0, 10)

const generateRevisionPlan = async (
    userId: string,
    input: { subjectId: string; examDate: Date; hoursPerDay: number },
) => {
    const subject = await prisma.subject.findFirst({ where: { id: input.subjectId, userId } })
    if (!subject) throw new AppError(404, 'Subject not found')

    const today = new Date()
    today.setUTCHours(0, 0, 0, 0)
    const exam = new Date(input.examDate)
    exam.setUTCHours(0, 0, 0, 0)
    const days = Math.round((exam.getTime() - today.getTime()) / 86_400_000)
    if (days < 1) throw new AppError(400, 'Exam date must be in the future')
    if (days > 90) throw new AppError(400, 'Exam date must be within the next 90 days')

    const notes = await prisma.note.findMany({
        where: { subjectId: subject.id, userId },
        select: { title: true },
        orderBy: { createdAt: 'asc' },
        take: 40,
    })
    if (!notes.length) throw new AppError(400, 'Add notes to this subject first so a plan can be built from them')

    const startKey = toDateKey(today)
    const examKey = toDateKey(exam)
    const out = await withAiTracking(userId, AiFeature.REVISION_PLAN, () =>
        generateStructured(
            SYSTEM.revision,
            revisionPrompt({
                subject: subject.name,
                topics: notes.map((n) => n.title),
                startDate: startKey,
                examDate: examKey,
                hoursPerDay: input.hoursPerDay,
            }),
            revisionOutputSchema,
            0.4,
        ),
    )

    // Never trust model output: drop tasks outside the window and cap each day's minutes.
    const maxMinutes = Math.round(input.hoursPerDay * 60)
    const perDay = new Map<string, number>()
    const tasks = out.tasks
        .filter((t) => t.date >= startKey && t.date < examKey)
        .sort((a, b) => a.date.localeCompare(b.date))
        .filter((t) => {
            const used = perDay.get(t.date) ?? 0
            if (used + t.minutes > maxMinutes) return false
            perDay.set(t.date, used + t.minutes)
            return true
        })
    if (!tasks.length) throw new AppError(502, 'The AI produced no usable schedule. Please try again.')

    const plan = await prisma.revisionPlan.create({
        data: {
            userId,
            subjectId: subject.id,
            title: `${subject.name} revision plan`,
            examDate: exam,
            hoursPerDay: input.hoursPerDay,
            tasks: {
                create: tasks.map((t) => ({
                    date: new Date(`${t.date}T00:00:00.000Z`),
                    topic: t.topic,
                    activity: t.activity,
                    minutes: t.minutes,
                })),
            },
        },
        include: { tasks: { orderBy: { date: 'asc' } } },
    })
    await logActivity(userId, 'AI_REVISION_PLAN', 'RevisionPlan', plan.id)
    return plan
}


export const AiService = {
    generateSummary,
    listSummaries,
    generateFlashcards,
    generateQuiz,
    chat,
    listSessions,
    getSession,
    deleteSession,
    generateRevisionPlan,
}
