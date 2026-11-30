import { z } from 'zod'
import { paginationSchema } from '../../utils/pagination'

export const FlashcardValidation = {
    create: z.object({
        subjectId: z.uuid(),
        noteId: z.uuid().optional(),
        front: z.string().trim().min(1).max(500),
        back: z.string().trim().min(1).max(1000),
    }),
    update: z
        .object({ front: z.string().trim().min(1).max(500), back: z.string().trim().min(1).max(1000) })
        .partial()
        .refine((v) => Object.keys(v).length > 0, 'Provide at least one field'),
    review: z.object({ correct: z.boolean() }),
    list: paginationSchema.extend({
        subjectId: z.uuid().optional(),
        noteId: z.uuid().optional(),
        due: z.enum(['true', 'false']).optional(),
        search: z.string().trim().max(100).optional(),
    }),
    idParam: z.object({ id: z.uuid() }),
}
