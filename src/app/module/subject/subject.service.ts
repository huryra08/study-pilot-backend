import { Prisma } from '../../../generated/prisma/client'
import { AppError } from '../../errors/AppError'
import { prisma } from '../../lib/prisma'
import { buildMeta, getPagination } from '../../utils/pagination'

type ListQuery = { page: number; limit: number; sortOrder: 'asc' | 'desc'; search?: string; sortBy: 'createdAt' | 'name' }

const create = async (userId: string, data: { name: string; description?: string; color?: string }) => {
    const exists = await prisma.subject.findUnique({ where: { userId_name: { userId, name: data.name } } })
    if (exists) throw new AppError(409, 'You already have a subject with this name')
    return prisma.subject.create({ data: { ...data, userId } })
}

const list = async (userId: string, q: ListQuery) => {
    const { page, limit, skip, take } = getPagination(q)
    const where: Prisma.SubjectWhereInput = {
        userId,
        ...(q.search ? { name: { contains: q.search, mode: 'insensitive' } } : {}),
    }
    const [items, total] = await prisma.$transaction([
        prisma.subject.findMany({
            where,
            skip,
            take,
            orderBy: { [q.sortBy]: q.sortOrder },
            include: { _count: { select: { notes: true, flashcards: true, quizzes: true } } },
        }),
        prisma.subject.count({ where }),
    ])
    return { items, meta: buildMeta(page, limit, total) }
}

const getOne = async (userId: string, id: string) => {
    const subject = await prisma.subject.findFirst({
        where: { id, userId },
        include: { _count: { select: { notes: true, flashcards: true, quizzes: true } } },
    })
    if (!subject) throw new AppError(404, 'Subject not found')
    return subject
}

const update = async (userId: string, id: string, data: Prisma.SubjectUpdateInput) => {
    await getOne(userId, id)
    return prisma.subject.update({ where: { id }, data })
}

const remove = async (userId: string, id: string) => {
    await getOne(userId, id)
    await prisma.subject.delete({ where: { id } })
}

export const SubjectService = { create, list, getOne, update, remove }
