import { RevisionTaskStatus } from '../../../generated/prisma/enums'
import { prisma } from '../../lib/prisma'

/** Consecutive days (ending today or yesterday) with at least one study activity. */
export const computeStreak = (dates: Date[], now = new Date()) => {
    const days = new Set(dates.map((d) => d.toISOString().slice(0, 10)))
    const key = (d: Date) => d.toISOString().slice(0, 10)
    const cursor = new Date(now)
    if (!days.has(key(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1) // streak survives until end of today
    let streak = 0
    while (days.has(key(cursor))) {
        streak++
        cursor.setUTCDate(cursor.getUTCDate() - 1)
    }
    return streak
}

const overview = async (userId: string) => {
    const since = new Date(Date.now() - 60 * 86_400_000)
    const now = new Date()

    const [subjects, notes, flashcards, dueFlashcards, attempts, recentCards, tasksDone, tasksTotal, masteredCards] = await Promise.all([
        prisma.subject.count({ where: { userId } }),
        prisma.note.count({ where: { userId } }),
        prisma.flashcard.count({ where: { subject: { userId } } }),
        prisma.flashcard.count({ where: { subject: { userId }, nextReviewAt: { lte: now } } }),
        prisma.quizAttempt.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            take: 200,
            select: { percentage: true, createdAt: true, quiz: { select: { subjectId: true, subject: { select: { name: true, color: true } } } } },
        }),
        prisma.flashcard.findMany({
            where: { subject: { userId }, lastReviewedAt: { gte: since } },
            select: { lastReviewedAt: true },
        }),
        prisma.revisionTask.count({ where: { plan: { userId }, status: RevisionTaskStatus.DONE } }),
        prisma.revisionTask.count({ where: { plan: { userId } } }),
        prisma.flashcard.count({ where: { subject: { userId }, box: 5 } }),
    ])

    const averageScore = attempts.length
        ? Math.round((attempts.reduce((s, a) => s + a.percentage, 0) / attempts.length) * 10) / 10
        : 0

    const bySubject = new Map<string, { subjectId: string; name: string; color: string; attempts: number; sum: number }>()
    for (const a of attempts) {
        const id = a.quiz.subjectId
        const row = bySubject.get(id) ?? { subjectId: id, name: a.quiz.subject.name, color: a.quiz.subject.color, attempts: 0, sum: 0 }
        row.attempts++
        row.sum += a.percentage
        bySubject.set(id, row)
    }

    const activityDates = [...attempts.map((a) => a.createdAt), ...recentCards.map((c) => c.lastReviewedAt as Date)]

    return {
        totals: { subjects, notes, flashcards, dueFlashcards, masteredCards, quizAttempts: attempts.length },
        averageScore,
        streakDays: computeStreak(activityDates),
        scoreTrend: attempts
            .slice(0, 10)
            .reverse()
            .map((a) => ({ date: a.createdAt, percentage: a.percentage })),
        subjectPerformance: [...bySubject.values()].map((r) => ({
            subjectId: r.subjectId,
            name: r.name,
            color: r.color,
            attempts: r.attempts,
            averageScore: Math.round((r.sum / r.attempts) * 10) / 10,
        })),
        revision: { done: tasksDone, total: tasksTotal },
    }
}

const today = async (userId: string) => {
    const start = new Date()
    start.setUTCHours(0, 0, 0, 0)
    const end = new Date(start.getTime() + 86_400_000)
    const [tasks, dueFlashcards] = await Promise.all([
        prisma.revisionTask.findMany({
            where: { plan: { userId }, date: { gte: start, lt: end } },
            include: { plan: { select: { id: true, title: true, subject: { select: { name: true, color: true } } } } },
            orderBy: { id: 'asc' },
        }),
        prisma.flashcard.count({ where: { subject: { userId }, nextReviewAt: { lte: new Date() } } }),
    ])
    return { tasks, dueFlashcards }
}

export const ProgressService = { overview, today }
