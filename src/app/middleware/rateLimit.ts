import { rateLimit } from 'express-rate-limit'
import config from '../config'

const make = (windowMs: number, limit: number, message: string) =>
    rateLimit({
        windowMs,
        limit: config.node_env === 'test' ? 10_000 : limit,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { success: false, statusCode: 429, message },
    })

export const globalLimiter = make(15 * 60 * 1000, 300, 'Too many requests. Please try again later.')
export const authLimiter = make(15 * 60 * 1000, 20, 'Too many authentication attempts. Please try again later.')
export const aiLimiter = make(60 * 1000, 10, 'AI requests are rate limited. Please slow down.')
