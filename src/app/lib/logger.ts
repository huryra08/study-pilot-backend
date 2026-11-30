import config from '../config'

type Level = 'info' | 'warn' | 'error'

const write = (level: Level, message: string, meta?: unknown) => {
    if (config.node_env === 'test') return
    const line = JSON.stringify({ time: new Date().toISOString(), level, message, ...(meta ? { meta } : {}) })
    ;(level === 'error' ? console.error : console.log)(line)
}

export const logger = {
    info: (m: string, meta?: unknown) => write('info', m, meta),
    warn: (m: string, meta?: unknown) => write('warn', m, meta),
    error: (m: string, meta?: unknown) => write('error', m, meta),
}
