import { z } from 'zod'
import { paginationSchema } from '../../utils/pagination'

export const RevisionValidation = {
    generate: z.object({
        subjectId: z.uuid(),
        examDate: z.coerce.date(),
        hoursPerDay: z.number().min(0.5).max(12).default(2),
    }),
    list: paginationSchema.extend({ subjectId: z.uuid().optional() }),
    taskStatus: z.object({ status: z.enum(['PENDING', 'DONE', 'SKIPPED']) }),
    idParam: z.object({ id: z.uuid() }),
}
