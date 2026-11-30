import { Server } from 'http'
import app from './app'
import config from './app/config'
import { logger } from './app/lib/logger'
import { prisma } from './app/lib/prisma'

let server: Server

const main = async () => {
    try {
        await prisma.$connect()
        logger.info('Connected to the database')
        server = app.listen(config.port, () => logger.info(`StudyPilot API listening on port ${config.port}`))
    } catch (error) {
        logger.error('Error starting the server', { error: (error as Error).message })
        await prisma.$disconnect()
        process.exit(1)
    }
}

const shutdown = async (signal: string) => {
    logger.info(`${signal} received, shutting down`)
    server?.close(async () => {
        await prisma.$disconnect()
        process.exit(0)
    })
    setTimeout(() => process.exit(1), 10_000).unref()
}

process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('unhandledRejection', (reason) => logger.error('Unhandled rejection', { reason: String(reason) }))

void main()
