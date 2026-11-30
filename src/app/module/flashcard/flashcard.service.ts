import { Prisma } from '../../../generated/prisma/client'
import { AppError } from '../../errors/AppError'
import { prisma } from '../../lib/prisma'
import { buildMeta, getPagination } from '../../utils/pagination'

// Leitner system: days until the next review for boxes 1..5.
export const BOX_INTERVAL_DAYS = [1, 2, 4, 7, 14]

export const nextBox = (box: number, correct: boolean) => (correct ? Math.min(5, box + 1) : 1)

export const nextReviewDate = (box: number, from = new Date()) =>
    new Date(from.getTime() + BOX_INTERVAL_DAYS[box - 1] * 86_400_000)

const owned = (userId: string): Prisma.FlashcardWhereInput => ({ subject: { userId } })

const getOne = async (userId: string, id: string) => {
    const card = await prisma.flashcard.findFirst({ where: { id, ...owned(userId) } })
    if (!card) throw new AppError(404, 'Flashcard not found')
    return card
}

const create = async (userId: string, data: { subjectId: string; noteId?: string; front: string; back: string }) => {
    const subject = await prisma.subject.findFirst({ where: { id: data.subjectId, userId }, select: { id: true } })
    if (!subject) throw new AppError(404, 'Subject not found')
    if (data.noteId) {
        const note = await prisma.note.findFirst({ where: { id: data.noteId, userId, subjectId: data.subjectId }, select: { id: true } })
        if (!note) throw new AppError(404, 'Note not found in this subject')
    }
    return prisma.flashcard.create({ data: { ...data, isAiGenerated: false } })
}

const list = async (
    userId: string,
    q: { page: number; limit: number; sortOrder: 'asc' | 'desc'; subjectId?: string; noteId?: string; due?: 'true' | 'false'; search?: string },
) => {
    const { page, limit, skip, take } = getPagination(q)
    const where: Prisma.FlashcardWhereInput = {
        ...owned(userId),
        ...(q.subjectId ? { subjectId: q.subjectId } : {}),
        ...(q.noteId ? { noteId: q.noteId } : {}),
        ...(q.due === 'true' ? { nextReviewAt: { lte: new Date() } } : {}),
        ...(q.search
            ? { OR: [{ front: { contains: q.search, mode: 'insensitive' } }, { back: { contains: q.search, mode: 'insensitive' } }] }
            : {}),
    }
    const [items, total] = await prisma.$transaction([
        prisma.flashcard.findMany({ where, skip, take, orderBy: q.due === 'true' ? { nextReviewAt: 'asc' } : { createdAt: q.sortOrder } }),
        prisma.flashcard.count({ where }),
    ])
    return { items, meta: buildMeta(page, limit, total) }
}

const update = async (userId: string, id: string, data: { front?: string; back?: string }) => {
    await getOne(userId, id)
    return prisma.flashcard.update({ where: { id }, data })
}

const review = async (userId: string, id: string, correct: boolean) => {
    const card = await getOne(userId, id)
    const box = nextBox(card.box, correct)
    const now = new Date()
    return prisma.flashcard.update({
        where: { id },
        data: { box, lastReviewedAt: now, nextReviewAt: nextReviewDate(box, now) },
    })
}

const remove = async (userId: string, id: string) => {
    await getOne(userId, id)
    await prisma.flashcard.delete({ where: { id } })
}

export const FlashcardService = { create, list, update, review, remove }
