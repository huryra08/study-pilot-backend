import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { Application, Request, Response } from 'express'
import helmet from 'helmet'
import httpStatus from 'http-status'
import morgan from 'morgan'
import config from './app/config'
import { globalErrorHandler } from './app/middleware/globalErrorHandler'
import { notFound } from './app/middleware/notFound'
import { globalLimiter } from './app/middleware/rateLimit'
import router from './app/routes'

const app: Application = express()

// Behind Render/Railway/Vercel proxies: needed for correct client IPs (rate limiting) and secure cookies.
app.set('trust proxy', 1)

app.use(helmet()) // security headers
app.use(
    cors({
        origin: (origin, cb) => {
            // Allow same-origin / server-to-server (no Origin) and the configured frontends only.
            if (!origin || config.frontend_urls.includes(origin)) return cb(null, true)
            cb(new Error('Not allowed by CORS'))
        },
        credentials: true,
    }),
)
if (config.node_env !== 'test') app.use(morgan(config.is_production ? 'combined' : 'dev'))
app.use(globalLimiter)

app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: true, limit: '1mb' }))
app.use(cookieParser())

app.get('/', (_req: Request, res: Response) => {
    res.status(httpStatus.OK).json({ success: true, message: 'Welcome to StudyPilot API' })
})
app.get('/health', (_req: Request, res: Response) => {
    res.status(httpStatus.OK).json({ success: true, status: 'ok', uptime: process.uptime() })
})

app.use('/api/v1', router)

// Order matters: 404 first, error handler last.
app.use(notFound)
app.use(globalErrorHandler)

export default app
