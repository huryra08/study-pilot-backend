import { z } from 'zod'
import { paginationSchema } from '../../utils/pagination'

export const QuizValidation = {
    list: paginationSchema.extend({
        subjectId: z.uuid().optional(),
        noteId: z.uuid().optional(),
        search: z.string().trim().max(100).optional(),
    }),
    attempt: z.object({
        answers: z
            .array(z.object({ questionId: z.uuid(), selectedIndex: z.number().int().min(0).max(10) }))
            .min(1)
            .max(50),
    }),
    idParam: z.object({ id: z.uuid() }),
}
