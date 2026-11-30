import { z } from 'zod'
import { paginationSchema } from '../../utils/pagination'

export const AiValidation = {
    noteIdParam: z.object({ noteId: z.uuid() }),
    idParam: z.object({ id: z.uuid() }),
    summary: z.object({ style: z.enum(['concise', 'detailed', 'bullet', 'eli5']).default('concise') }),
    flashcards: z.object({ count: z.number().int().min(3).max(30).default(10) }),
    quiz: z.object({
        count: z.number().int().min(3).max(20).default(8),
        difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
    }),
    chat: z
        .object({
            message: z.string().trim().min(2).max(1000),
            sessionId: z.uuid().optional(),
            noteId: z.uuid().optional(),
            subjectId: z.uuid().optional(),
        })
        .refine((v) => !(v.noteId && v.subjectId), 'Provide either noteId or subjectId, not both'),
    sessions: paginationSchema,
}
