import { AiFeature } from '../../generated/prisma/enums'
import config from '../config'
import { AppError } from '../errors/AppError'
import { prisma } from '../lib/prisma'
import { logger } from '../lib/logger'
import { AiResult, AiUsage } from './gemini.client'

export const estimateCostUsd = (u: AiUsage) =>
    (u.promptTokens / 1_000_000) * config.ai.price_input_per_m + (u.completionTokens / 1_000_000) * config.ai.price_output_per_m

const startOfUtcDay = () => {
    const d = new Date()
    d.setUTCHours(0, 0, 0, 0)
    return d
}

/** Per-user daily quota: protects API cost and keeps one user from draining the shared key. */
export const assertWithinDailyLimit = async (userId: string) => {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { dailyAiLimit: true } })
    const used = await prisma.aiUsageLog.count({
        where: { userId, createdAt: { gte: startOfUtcDay() }, feature: { not: AiFeature.EMBEDDING } },
    })
    const limit = user?.dailyAiLimit ?? 50
    if (used >= limit) throw new AppError(429, `Daily AI limit reached (${limit} requests). Try again tomorrow.`)
}

/** Runs an AI call, enforcing quota and recording tokens, cost, latency and failures. */
export const withAiTracking = async <T>(
    userId: string,
    feature: AiFeature,
    fn: () => Promise<AiResult<T>>,
): Promise<T> => {
    if (feature !== AiFeature.EMBEDDING) await assertWithinDailyLimit(userId)
    const started = Date.now()
    try {
        const { data, usage } = await fn()
        await record(userId, feature, usage, Date.now() - started, true)
        return data
    } catch (error) {
        await record(userId, feature, { promptTokens: 0, completionTokens: 0 }, Date.now() - started, false, (error as Error).message)
        throw error
    }
}

const record = async (
    userId: string,
    feature: AiFeature,
    usage: AiUsage,
    latencyMs: number,
    success: boolean,
    error?: string,
) => {
    try {
        await prisma.aiUsageLog.create({
            data: {
                userId,
                feature,
                model: feature === AiFeature.EMBEDDING ? config.ai.embedding_model : config.ai.model,
                promptTokens: usage.promptTokens,
                completionTokens: usage.completionTokens,
                costUsd: estimateCostUsd(usage),
                latencyMs,
                success,
                error: error?.slice(0, 300),
            },
        })
    } catch (e) {
        logger.warn('Failed to record AI usage', { error: (e as Error).message })
    }
}
