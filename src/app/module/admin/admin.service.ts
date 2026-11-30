import { Prisma } from '../../../generated/prisma/client'
import { Role, UserStatus } from '../../../generated/prisma/enums'
import { AppError } from '../../errors/AppError'
import { logActivity } from '../../lib/activity'
import { prisma } from '../../lib/prisma'
import { buildMeta, getPagination } from '../../utils/pagination'
import { IRequestUser } from '../auth/auth.interface'

const userSelect = {
    id: true,
    name: true,
    email: true,
    role: true,
    status: true,
    emailVerified: true,
    dailyAiLimit: true,
    lastLoginAt: true,
    createdAt: true,
    _count: { select: { notes: true, subjects: true, aiUsageLogs: true } },
} satisfies Prisma.UserSelect

// ---------- Stats & AI cost monitoring ----------
const stats = async () => {
    const startToday = new Date()
    startToday.setUTCHours(0, 0, 0, 0)
    const since7 = new Date(Date.now() - 7 * 86_400_000)
    const since30 = new Date(Date.now() - 30 * 86_400_000)

    const [users, active, blocked, newUsers7d, notes, subjects, quizzes, attempts, flashcards, aiAgg, aiToday, aiFailed, byFeature, daily, topUsers] =
        await Promise.all([
            prisma.user.count({ where: { isDeleted: false } }),
            prisma.user.count({ where: { status: UserStatus.ACTIVE, isDeleted: false } }),
            prisma.user.count({ where: { status: UserStatus.BLOCKED } }),
            prisma.user.count({ where: { createdAt: { gte: since7 } } }),
            prisma.note.count(),
            prisma.subject.count(),
            prisma.quiz.count(),
            prisma.quizAttempt.count(),
            prisma.flashcard.count(),
            prisma.aiUsageLog.aggregate({
                _count: true,
                _sum: { costUsd: true, promptTokens: true, completionTokens: true },
                _avg: { latencyMs: true },
            }),
            prisma.aiUsageLog.aggregate({ where: { createdAt: { gte: startToday } }, _count: true, _sum: { costUsd: true } }),
            prisma.aiUsageLog.count({ where: { success: false } }),
            prisma.aiUsageLog.groupBy({
                by: ['feature'],
                _count: true,
                _sum: { costUsd: true, promptTokens: true, completionTokens: true },
            }),
            prisma.$queryRaw<{ day: Date; requests: bigint; cost: number }[]>`
                SELECT date_trunc('day', "createdAt") AS day, COUNT(*) AS requests, COALESCE(SUM("costUsd"), 0) AS cost
                FROM ai_usage_logs WHERE "createdAt" >= ${since30}
                GROUP BY 1 ORDER BY 1 ASC`,
            prisma.aiUsageLog.groupBy({
                by: ['userId'],
                _count: true,
                _sum: { costUsd: true },
                orderBy: { _sum: { costUsd: 'desc' } },
                take: 5,
            }),
        ])

    const topUserRows = await prisma.user.findMany({
        where: { id: { in: topUsers.map((u) => u.userId) } },
        select: { id: true, name: true, email: true },
    })

    return {
        users: { total: users, active, blocked, newLast7Days: newUsers7d },
        content: { notes, subjects, quizzes, quizAttempts: attempts, flashcards },
        ai: {
            totalRequests: aiAgg._count,
            requestsToday: aiToday._count,
            failedRequests: aiFailed,
            totalCostUsd: aiAgg._sum.costUsd ?? 0,
            costTodayUsd: aiToday._sum.costUsd ?? 0,
            promptTokens: aiAgg._sum.promptTokens ?? 0,
            completionTokens: aiAgg._sum.completionTokens ?? 0,
            avgLatencyMs: Math.round(aiAgg._avg.latencyMs ?? 0),
            byFeature: byFeature.map((f) => ({
                feature: f.feature,
                requests: f._count,
                costUsd: f._sum.costUsd ?? 0,
                tokens: (f._sum.promptTokens ?? 0) + (f._sum.completionTokens ?? 0),
            })),
            dailyLast30Days: daily.map((d) => ({ day: d.day, requests: Number(d.requests), costUsd: Number(d.cost) })),
            topUsersByCost: topUsers.map((u) => ({
                ...(topUserRows.find((r) => r.id === u.userId) ?? { id: u.userId }),
                requests: u._count,
                costUsd: u._sum.costUsd ?? 0,
            })),
        },
    }
}

const aiUsage = async (q: { page: number; limit: number; feature?: never; userId?: string; success?: 'true' | 'false' } & Record<string, unknown>) => {
    const { page, limit, skip, take } = getPagination(q)
    const where: Prisma.AiUsageLogWhereInput = {
        ...(q.feature ? { feature: q.feature } : {}),
        ...(q.userId ? { userId: q.userId } : {}),
        ...(q.success ? { success: q.success === 'true' } : {}),
    }
    const [items, total] = await prisma.$transaction([
        prisma.aiUsageLog.findMany({
            where,
            skip,
            take,
            orderBy: { createdAt: 'desc' },
            include: { user: { select: { id: true, name: true, email: true } } },
        }),
        prisma.aiUsageLog.count({ where }),
    ])
    return { items, meta: buildMeta(page, limit, total) }
}

// ---------- User management ----------
const listUsers = async (q: { page: number; limit: number; sortOrder: 'asc' | 'desc'; search?: string; role?: Role; status?: UserStatus }) => {
    const { page, limit, skip, take } = getPagination(q)
    const where: Prisma.UserWhereInput = {
        ...(q.role ? { role: q.role } : {}),
        ...(q.status ? { status: q.status } : {}),
        ...(q.search
            ? { OR: [{ name: { contains: q.search, mode: 'insensitive' } }, { email: { contains: q.search, mode: 'insensitive' } }] }
            : {}),
    }
    const [items, total] = await prisma.$transaction([
        prisma.user.findMany({ where, skip, take, orderBy: { createdAt: q.sortOrder }, select: userSelect }),
        prisma.user.count({ where }),
    ])
    return { items, meta: buildMeta(page, limit, total) }
}

/**
 * Authority rules (enforced here, not just in the UI):
 *  - nobody can act on themselves
 *  - ADMIN can only manage regular USERs
 *  - SUPER_ADMIN can manage anyone except other SUPER_ADMINs
 */
const getManageable = async (actor: IRequestUser, targetId: string) => {
    if (actor.userId === targetId) throw new AppError(400, 'You cannot perform this action on your own account')
    const target = await prisma.user.findUnique({ where: { id: targetId } })
    if (!target || target.isDeleted) throw new AppError(404, 'User not found')
    if (target.role === Role.SUPER_ADMIN) throw new AppError(403, 'Super admins cannot be modified')
    if (actor.role === Role.ADMIN && target.role !== Role.USER) throw new AppError(403, 'Admins can only manage regular users')
    return target
}

const setStatus = async (actor: IRequestUser, id: string, status: 'ACTIVE' | 'BLOCKED') => {
    await getManageable(actor, id)
    const [user] = await prisma.$transaction([
        prisma.user.update({ where: { id }, data: { status }, select: userSelect }),
        // Blocking also kills every active session immediately.
        ...(status === 'BLOCKED' ? [prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } })] : []),
    ])
    await logActivity(actor.userId, status === 'BLOCKED' ? 'ADMIN_BLOCK_USER' : 'ADMIN_UNBLOCK_USER', 'User', id)
    return user
}

const setRole = async (actor: IRequestUser, id: string, role: 'ADMIN' | 'USER') => {
    if (actor.role !== Role.SUPER_ADMIN) throw new AppError(403, 'Only a super admin can change roles')
    await getManageable(actor, id)
    const user = await prisma.user.update({ where: { id }, data: { role }, select: userSelect })
    await logActivity(actor.userId, 'ADMIN_CHANGE_ROLE', 'User', id, { role })
    return user
}

const setAiLimit = async (actor: IRequestUser, id: string, dailyAiLimit: number) => {
    await getManageable(actor, id)
    const user = await prisma.user.update({ where: { id }, data: { dailyAiLimit }, select: userSelect })
    await logActivity(actor.userId, 'ADMIN_SET_AI_LIMIT', 'User', id, { dailyAiLimit })
    return user
}

const deleteUser = async (actor: IRequestUser, id: string) => {
    await getManageable(actor, id)
    await prisma.$transaction([
        prisma.user.update({ where: { id }, data: { isDeleted: true, deletedAt: new Date(), status: UserStatus.DELETED } }),
        prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ])
    await logActivity(actor.userId, 'ADMIN_DELETE_USER', 'User', id)
}

// ---------- Content moderation ----------
const listNotes = async (q: { page: number; limit: number; sortOrder: 'asc' | 'desc'; search?: string }) => {
    const { page, limit, skip, take } = getPagination(q)
    const where: Prisma.NoteWhereInput = q.search
        ? { OR: [{ title: { contains: q.search, mode: 'insensitive' } }, { user: { email: { contains: q.search, mode: 'insensitive' } } }] }
        : {}
    const [items, total] = await prisma.$transaction([
        prisma.note.findMany({
            where,
            skip,
            take,
            orderBy: { createdAt: q.sortOrder },
            select: {
                id: true,
                title: true,
                sourceType: true,
                fileName: true,
                wordCount: true,
                createdAt: true,
                user: { select: { id: true, name: true, email: true } },
                subject: { select: { id: true, name: true } },
            },
        }),
        prisma.note.count({ where }),
    ])
    return { items, meta: buildMeta(page, limit, total) }
}

const deleteNote = async (actor: IRequestUser, id: string) => {
    const note = await prisma.note.findUnique({ where: { id }, select: { id: true, userId: true } })
    if (!note) throw new AppError(404, 'Note not found')
    await prisma.note.delete({ where: { id } })
    await logActivity(actor.userId, 'ADMIN_DELETE_NOTE', 'Note', id, { ownerId: note.userId })
}

const activity = async (q: { page: number; limit: number; userId?: string; action?: string }) => {
    const { page, limit, skip, take } = getPagination(q)
    const where: Prisma.ActivityLogWhereInput = {
        ...(q.userId ? { userId: q.userId } : {}),
        ...(q.action ? { action: { contains: q.action, mode: 'insensitive' } } : {}),
    }
    const [items, total] = await prisma.$transaction([
        prisma.activityLog.findMany({
            where,
            skip,
            take,
            orderBy: { createdAt: 'desc' },
            include: { user: { select: { id: true, name: true, email: true } } },
        }),
        prisma.activityLog.count({ where }),
    ])
    return { items, meta: buildMeta(page, limit, total) }
}

export const AdminService = { stats, aiUsage, listUsers, setStatus, setRole, setAiLimit, deleteUser, listNotes, deleteNote, activity }
