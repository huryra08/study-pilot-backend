import { RevisionTaskStatus } from '../../../generated/prisma/enums'
import { AppError } from '../../errors/AppError'
import { prisma } from '../../lib/prisma'
import { buildMeta, getPagination } from '../../utils/pagination'

const list = async (userId: string, q: { page: number; limit: number; subjectId?: string }) => {
    const { page, limit, skip, take } = getPagination(q)
    const where = { userId, ...(q.subjectId ? { subjectId: q.subjectId } : {}) }
    const [items, total] = await prisma.$transaction([
        prisma.revisionPlan.findMany({
            where,
            skip,
            take,
            orderBy: { createdAt: 'desc' },
            include: { subject: { select: { id: true, name: true, color: true } }, _count: { select: { tasks: true } } },
        }),
        prisma.revisionPlan.count({ where }),
    ])
    return { items, meta: buildMeta(page, limit, total) }
}

const getOne = async (userId: string, id: string) => {
    const plan = await prisma.revisionPlan.findFirst({
        where: { id, userId },
        include: { subject: { select: { id: true, name: true, color: true } }, tasks: { orderBy: [{ date: 'asc' }, { id: 'asc' }] } },
    })
    if (!plan) throw new AppError(404, 'Revision plan not found')
    const done = plan.tasks.filter((t) => t.status === RevisionTaskStatus.DONE).length
    return { ...plan, progress: { done, total: plan.tasks.length } }
}

const updateTask = async (userId: string, taskId: string, status: RevisionTaskStatus) => {
    const task = await prisma.revisionTask.findFirst({ where: { id: taskId, plan: { userId } } })
    if (!task) throw new AppError(404, 'Task not found')
    return prisma.revisionTask.update({ where: { id: taskId }, data: { status } })
}

const remove = async (userId: string, id: string) => {
    await getOne(userId, id)
    await prisma.revisionPlan.delete({ where: { id } })
}

export const RevisionService = { list, getOne, updateTask, remove }
