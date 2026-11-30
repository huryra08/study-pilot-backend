import { Prisma } from '../../../generated/prisma/client'
import { NoteSourceType } from '../../../generated/prisma/enums'
import { AppError } from '../../errors/AppError'
import { logActivity } from '../../lib/activity'
import { prisma } from '../../lib/prisma'
import { countWords, extractTextFromFile, normalizeText, sourceTypeFromMime } from '../../utils/extractText'
import { buildMeta, getPagination } from '../../utils/pagination'

const listSelect = {
    id: true,
    title: true,
    sourceType: true,
    fileName: true,
    fileSize: true,
    wordCount: true,
    isPinned: true,
    isEmbedded: true,
    createdAt: true,
    updatedAt: true,
    subjectId: true,
    subject: { select: { id: true, name: true, color: true } },
} satisfies Prisma.NoteSelect

type ListQuery = {
    page: number
    limit: number
    sortOrder: 'asc' | 'desc'
    subjectId?: string
    search?: string
    pinned?: 'true' | 'false'
    sourceType?: NoteSourceType
    sortBy: 'createdAt' | 'title' | 'wordCount'
}

const assertSubject = async (userId: string, subjectId: string) => {
    const subject = await prisma.subject.findFirst({ where: { id: subjectId, userId }, select: { id: true } })
    if (!subject) throw new AppError(404, 'Subject not found')
}

const create = async (
    userId: string,
    body: { title: string; subjectId: string; text?: string },
    file?: Express.Multer.File,
) => {
    await assertSubject(userId, body.subjectId)
    if (!file && !body.text?.trim()) throw new AppError(400, 'Upload a file or provide text')

    let content: string
    let meta: { sourceType: NoteSourceType; fileName?: string; mimeType?: string; fileSize?: number }
    if (file) {
        content = await extractTextFromFile(file.buffer, file.mimetype)
        meta = {
            sourceType: sourceTypeFromMime(file.mimetype),
            // multer decodes names as latin1; strip path parts defensively.
            fileName: file.originalname.replace(/[\\/]/g, '_').slice(0, 200),
            mimeType: file.mimetype,
            fileSize: file.size,
        }
    } else {
        content = normalizeText(body.text as string)
        if (content.length < 20) throw new AppError(400, 'Text is too short (min 20 characters)')
        meta = { sourceType: NoteSourceType.TEXT }
    }

    const note = await prisma.note.create({
        data: { ...meta, title: body.title, content, wordCount: countWords(content), userId, subjectId: body.subjectId },
        select: listSelect,
    })
    await logActivity(userId, 'NOTE_CREATED', 'Note', note.id, { sourceType: meta.sourceType })
    return note
}

const list = async (userId: string, q: ListQuery) => {
    const { page, limit, skip, take } = getPagination(q)
    const where: Prisma.NoteWhereInput = {
        userId,
        ...(q.subjectId ? { subjectId: q.subjectId } : {}),
        ...(q.sourceType ? { sourceType: q.sourceType } : {}),
        ...(q.pinned ? { isPinned: q.pinned === 'true' } : {}),
        ...(q.search
            ? {
                  OR: [
                      { title: { contains: q.search, mode: 'insensitive' } },
                      { content: { contains: q.search, mode: 'insensitive' } },
                  ],
              }
            : {}),
    }
    const [items, total] = await prisma.$transaction([
        prisma.note.findMany({
            where,
            skip,
            take,
            select: listSelect,
            orderBy: [{ isPinned: 'desc' }, { [q.sortBy]: q.sortOrder }],
        }),
        prisma.note.count({ where }),
    ])
    return { items, meta: buildMeta(page, limit, total) }
}

const getOne = async (userId: string, id: string) => {
    const note = await prisma.note.findFirst({
        where: { id, userId },
        include: {
            subject: { select: { id: true, name: true, color: true } },
            _count: { select: { summaries: true, flashcards: true, quizzes: true } },
        },
    })
    if (!note) throw new AppError(404, 'Note not found')
    return note
}

const update = async (
    userId: string,
    id: string,
    data: { title?: string; content?: string; subjectId?: string; isPinned?: boolean },
) => {
    const existing = await getOne(userId, id)
    if (data.subjectId) await assertSubject(userId, data.subjectId)

    const contentChanged = data.content !== undefined && data.content !== existing.content
    return prisma.$transaction(async (tx) => {
        if (contentChanged) await tx.noteChunk.deleteMany({ where: { noteId: id } }) // embeddings are stale now
        return tx.note.update({
            where: { id },
            data: {
                ...data,
                ...(contentChanged
                    ? { content: normalizeText(data.content as string), wordCount: countWords(data.content as string), isEmbedded: false }
                    : {}),
            },
            select: listSelect,
        })
    })
}

const remove = async (userId: string, id: string) => {
    await getOne(userId, id)
    await prisma.note.delete({ where: { id } })
    await logActivity(userId, 'NOTE_DELETED', 'Note', id)
}

export const NoteService = { create, list, getOne, update, remove }
