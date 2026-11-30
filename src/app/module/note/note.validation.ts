import { z } from 'zod'
import { paginationSchema } from '../../utils/pagination'

export const NoteValidation = {
    // multipart fields arrive as strings
    create: z.object({
        title: z.string().trim().min(1).max(150),
        subjectId: z.uuid(),
        text: z.string().max(200_000).optional(),
    }),
    update: z
        .object({
            title: z.string().trim().min(1).max(150),
            content: z.string().min(20).max(200_000),
            subjectId: z.uuid(),
            isPinned: z.boolean(),
        })
        .partial()
        .refine((v) => Object.keys(v).length > 0, 'Provide at least one field'),
    list: paginationSchema.extend({
        subjectId: z.uuid().optional(),
        search: z.string().trim().max(100).optional(),
        pinned: z.enum(['true', 'false']).optional(),
        sourceType: z.enum(['PDF', 'DOCX', 'TEXT']).optional(),
        sortBy: z.enum(['createdAt', 'title', 'wordCount']).default('createdAt'),
    }),
    idParam: z.object({ id: z.uuid() }),
}
