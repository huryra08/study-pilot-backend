import { z } from 'zod'
import { paginationSchema } from '../../utils/pagination'

export const AdminValidation = {
    idParam: z.object({ id: z.uuid() }),
    users: paginationSchema.extend({
        search: z.string().trim().max(100).optional(),
        role: z.enum(['SUPER_ADMIN', 'ADMIN', 'USER']).optional(),
        status: z.enum(['ACTIVE', 'BLOCKED', 'DELETED']).optional(),
    }),
    status: z.object({ status: z.enum(['ACTIVE', 'BLOCKED']) }),
    role: z.object({ role: z.enum(['ADMIN', 'USER']) }),
    aiLimit: z.object({ dailyAiLimit: z.number().int().min(0).max(1000) }),
    aiUsage: paginationSchema.extend({
        feature: z.enum(['SUMMARY', 'FLASHCARDS', 'QUIZ', 'CHAT', 'REVISION_PLAN', 'EMBEDDING']).optional(),
        userId: z.uuid().optional(),
        success: z.enum(['true', 'false']).optional(),
    }),
    notes: paginationSchema.extend({ search: z.string().trim().max(100).optional() }),
    activity: paginationSchema.extend({ userId: z.uuid().optional(), action: z.string().max(60).optional() }),
}
