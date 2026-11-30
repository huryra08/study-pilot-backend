import { z } from 'zod'
import { paginationSchema } from '../../utils/pagination'

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a hex value like #6366f1')

export const SubjectValidation = {
    create: z.object({
        name: z.string().trim().min(1).max(80),
        description: z.string().trim().max(500).optional(),
        color: color.optional(),
    }),
    update: z
        .object({
            name: z.string().trim().min(1).max(80),
            description: z.string().trim().max(500).nullable(),
            color,
        })
        .partial()
        .refine((v) => Object.keys(v).length > 0, 'Provide at least one field'),
    list: paginationSchema.extend({
        search: z.string().trim().max(100).optional(),
        sortBy: z.enum(['createdAt', 'name']).default('createdAt'),
    }),
    idParam: z.object({ id: z.uuid() }),
}
