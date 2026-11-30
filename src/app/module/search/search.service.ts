import { prisma } from '../../lib/prisma'

/** Builds a short snippet around the first match. */
export const makeSnippet = (text: string, q: string, radius = 70) => {
    const i = text.toLowerCase().indexOf(q.toLowerCase())
    if (i < 0) return text.slice(0, radius * 2)
    const start = Math.max(0, i - radius)
    return (start > 0 ? '…' : '') + text.slice(start, i + q.length + radius) + (i + q.length + radius < text.length ? '…' : '')
}

const globalSearch = async (userId: string, q: string, limit: number) => {
    const contains = { contains: q, mode: 'insensitive' as const }
    const [subjects, notes, flashcards, quizzes] = await Promise.all([
        prisma.subject.findMany({ where: { userId, name: contains }, take: limit, select: { id: true, name: true, color: true } }),
        prisma.note.findMany({
            where: { userId, OR: [{ title: contains }, { content: contains }] },
            take: limit,
            select: { id: true, title: true, content: true, subject: { select: { id: true, name: true } } },
        }),
        prisma.flashcard.findMany({
            where: { subject: { userId }, OR: [{ front: contains }, { back: contains }] },
            take: limit,
            select: { id: true, front: true, back: true, subjectId: true },
        }),
        prisma.quiz.findMany({
            where: { subject: { userId }, title: contains },
            take: limit,
            select: { id: true, title: true, subjectId: true },
        }),
    ])
    return {
        subjects,
        notes: notes.map(({ content, ...n }) => ({ ...n, snippet: makeSnippet(content, q) })),
        flashcards,
        quizzes,
    }
}

export const SearchService = { globalSearch }
