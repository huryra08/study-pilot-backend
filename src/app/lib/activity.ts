import { prisma } from './prisma'
import { logger } from './logger'

export const logActivity = async (
    userId: string | null,
    action: string,
    entity?: string,
    entityId?: string,
    metadata?: Record<string, unknown>,
) => {
    try {
        await prisma.activityLog.create({
            data: { userId, action, entity, entityId, metadata: metadata as object | undefined },
        })
    } catch (error) {
        logger.warn('Failed to write activity log', { action, error: (error as Error).message })
    }
}
