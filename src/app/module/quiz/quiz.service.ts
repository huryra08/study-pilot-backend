import { Prisma } from '../../../generated/prisma/client'
import { AppError } from '../../errors/AppError'
import { logActivity } from '../../lib/activity'
import { prisma } from '../../lib/prisma'
import { buildMeta, getPagination } from '../../utils/pagination'

export type Answer = { questionId: string; selectedIndex: number }
type Question = { id: string; correctIndex: number; options: string[]; explanation: string | null; question: string }

/** Pure scoring function (unit-tested). Unanswered questions count as wrong; duplicate answers use the last. */
export const scoreAttempt = (questions: Question[], answers: Answer[]) => {
    const chosen = new Map(answers.map((a) => [a.questionId, a.selectedIndex]))
    const results = questions.map((q) => {
        const selectedIndex = chosen.has(q.id) ? (chosen.get(q.id) as number) : null
        return {
            questionId: q.id,
            question: q.question,
            options: q.options,
            selectedIndex,
            correctIndex: q.correctIndex,
            isCorrect: selectedIndex === q.correctIndex,
            explanation: q.explanation,
        }
    })
    const score = results.filter((r) => r.isCorrect).length
    const total = questions.length
    return { score, total, percentage: total ? Math.round((score / total) * 1000) / 10 : 0, results }
}

const getOwned = async (userId: string, id: string) => {
    const quiz = await prisma.quiz.findFirst({
        where: { id, subject: { userId } },
        include: { questions: { orderBy: { position: 'asc' } }, subject: { select: { id: true, name: true } } },
    })
    if (!quiz) throw new AppError(404, 'Quiz not found')
    return quiz
}

const list = async (
    userId: string,
    q: { page: number; limit: number; sortOrder: 'asc' | 'desc'; subjectId?: string; noteId?: string; search?: string },
) => {
    const { page, limit, skip, take } = getPagination(q)
    const where: Prisma.QuizWhereInput = {
        subject: { userId },
        ...(q.subjectId ? { subjectId: q.subjectId } : {}),
        ...(q.noteId ? { noteId: q.noteId } : {}),
        ...(q.search ? { title: { contains: q.search, mode: 'insensitive' } } : {}),
    }
    const [items, total] = await prisma.$transaction([
        prisma.quiz.findMany({
            where,
            skip,
            take,
            orderBy: { createdAt: q.sortOrder },
            include: {
                subject: { select: { id: true, name: true, color: true } },
                _count: { select: { questions: true, attempts: true } },
            },
        }),
        prisma.quiz.count({ where }),
    ])
    return { items, meta: buildMeta(page, limit, total) }
}

/** Quiz for taking: correct answers and explanations are NOT sent to the client. */
const getForTaking = async (userId: string, id: string) => {
    const quiz = await getOwned(userId, id)
    return {
        ...quiz,
        questions: quiz.questions.map(({ correctIndex: _c, explanation: _e, ...q }) => q),
    }
}

const submitAttempt = async (userId: string, id: string, answers: Answer[]) => {
    const quiz = await getOwned(userId, id)
    const valid = new Set(quiz.questions.map((q) => q.id))
    if (answers.some((a) => !valid.has(a.questionId))) throw new AppError(400, 'Answers contain a question that is not part of this quiz')

    const result = scoreAttempt(quiz.questions, answers) // scored server-side only
    const attempt = await prisma.quizAttempt.create({
        data: {
            quizId: id,
            userId,
            score: result.score,
            total: result.total,
            percentage: result.percentage,
            answers: result.results as unknown as Prisma.InputJsonValue,
        },
    })
    await logActivity(userId, 'QUIZ_ATTEMPTED', 'Quiz', id, { score: result.score, total: result.total })
    return { attemptId: attempt.id, ...result }
}

const listAttempts = async (userId: string, quizId: string) => {
    await getOwned(userId, quizId)
    return prisma.quizAttempt.findMany({
        where: { quizId, userId },
        orderBy: { createdAt: 'desc' },
        select: { id: true, score: true, total: true, percentage: true, createdAt: true },
    })
}

const getAttempt = async (userId: string, attemptId: string) => {
    const attempt = await prisma.quizAttempt.findFirst({ where: { id: attemptId, userId } })
    if (!attempt) throw new AppError(404, 'Attempt not found')
    return attempt
}

const remove = async (userId: string, id: string) => {
    await getOwned(userId, id)
    await prisma.quiz.delete({ where: { id } })
}

export const QuizService = { list, getForTaking, submitAttempt, listAttempts, getAttempt, remove }
