import { NextFunction, Request, Response } from 'express'
import httpStatus from 'http-status'
import multer from 'multer'
import { ZodError } from 'zod'
import { Prisma } from '../../generated/prisma/client'
import config from '../config'
import { AppError } from '../errors/AppError'
import { logger } from '../lib/logger'

export const globalErrorHandler = (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    let statusCode: number = httpStatus.INTERNAL_SERVER_ERROR
    let message = 'Internal Server Error'
    let details: unknown

    if (err instanceof AppError) {
        statusCode = err.statusCode
        message = err.message
        details = err.details
    } else if (err instanceof ZodError) {
        statusCode = httpStatus.BAD_REQUEST
        message = 'Validation failed'
        details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
    } else if (err instanceof multer.MulterError) {
        statusCode = err.code === 'LIMIT_FILE_SIZE' ? httpStatus.REQUEST_ENTITY_TOO_LARGE : httpStatus.BAD_REQUEST
        message = err.code === 'LIMIT_FILE_SIZE' ? `File too large (max ${config.max_upload_mb}MB)` : err.message
    } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === 'P2002') {
            statusCode = httpStatus.CONFLICT
            message = 'A record with this value already exists'
        } else if (err.code === 'P2003') {
            statusCode = httpStatus.BAD_REQUEST
            message = 'Related record not found'
        } else if (err.code === 'P2025') {
            statusCode = httpStatus.NOT_FOUND
            message = 'Record not found'
        }
    } else if (err instanceof Prisma.PrismaClientValidationError) {
        statusCode = httpStatus.BAD_REQUEST
        message = 'Invalid or missing fields'
    } else if (err instanceof SyntaxError && 'body' in err) {
        statusCode = httpStatus.BAD_REQUEST
        message = 'Malformed JSON body'
    }

    if (statusCode >= 500) {
        logger.error(message, { error: (err as Error)?.message, stack: (err as Error)?.stack })
    }

    res.status(statusCode).json({
        success: false,
        statusCode,
        message: statusCode >= 500 && config.is_production ? 'Internal Server Error' : message,
        details,
        stack: config.node_env === 'development' ? (err as Error)?.stack : undefined,
    })
}
