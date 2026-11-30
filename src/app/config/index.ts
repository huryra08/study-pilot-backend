import dotenv from 'dotenv'
import path from 'path'

dotenv.config({ path: path.join(process.cwd(), '.env') })

const required = (key: string): string => {
    const value = process.env[key]
    if (!value) throw new Error(`Missing required environment variable: ${key}`)
    return value
}

const num = (key: string, fallback: number): number => {
    const value = Number(process.env[key])
    return Number.isFinite(value) && process.env[key] !== '' && process.env[key] !== undefined ? value : fallback
}

const isTest = process.env.NODE_ENV === 'test'

export default {
    node_env: process.env.NODE_ENV ?? 'development',
    is_production: process.env.NODE_ENV === 'production',
    port: num('PORT', 5000),
    database_url: process.env.DATABASE_URL,
    backend_url: process.env.BACKEND_URL ?? 'http://localhost:5000',
    frontend_urls: (process.env.FRONTEND_URL ?? 'http://localhost:3000')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),
    bcrypt_salt_rounds: num('BCRYPT_SALT_ROUNDS', 10),
    jwt_access_secret: isTest ? (process.env.JWT_ACCESS_SECRET ?? 'test-access-secret') : required('JWT_ACCESS_SECRET'),
    jwt_refresh_secret: isTest ? (process.env.JWT_REFRESH_SECRET ?? 'test-refresh-secret') : required('JWT_REFRESH_SECRET'),
    jwt_access_expires_in: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
    jwt_refresh_expires_in: process.env.JWT_REFRESH_EXPIRES_IN ?? '7d',
    seed: {
        admin_email: process.env.SEED_ADMIN_EMAIL ?? 'admin@studypilot.dev',
        admin_password: process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123!',
    },
    ai: {
        api_key: process.env.GEMINI_API_KEY ?? '',
        model: process.env.GEMINI_MODEL ?? 'gemini-3.8-flash',
        fallback_model: process.env.GEMINI_FALLBACK_MODEL,
        embedding_model: process.env.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-001',
        timeout_ms: num('AI_TIMEOUT_MS', 45000),
        price_input_per_m: num('AI_PRICE_INPUT_PER_M', 0.3),
        price_output_per_m: num('AI_PRICE_OUTPUT_PER_M', 2.5),
    },
    max_upload_mb: num('MAX_UPLOAD_MB', 10),
    smtp: {
        host: process.env.SMTP_HOST ?? '',
        port: num('SMTP_PORT', 587),
        user: process.env.SMTP_USER ?? '',
        pass: process.env.SMTP_PASS ?? '',
        from: process.env.SMTP_FROM ?? 'StudyPilot <no-reply@studypilot.dev>',
    },
}
