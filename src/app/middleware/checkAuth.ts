import { NextFunction, Request, Response } from 'express'
import { Role, UserStatus } from '../../generated/prisma/enums'
import config from '../config'
import { AppError } from '../errors/AppError'
import { prisma } from '../lib/prisma'
import { catchAsync } from '../utils/catchAsync'
import { jwtUtils } from '../utils/jwt'

declare global {
    namespace Express {
        interface Request {
            user?: { email: string; name: string; userId: string; role: Role }
        }
    }
}

const extractToken = (req: Request): string | undefined => {
    if (req.cookies?.accessToken) return req.cookies.accessToken
    const header = req.headers.authorization
    return header?.startsWith('Bearer ') ? header.split(' ')[1] : undefined
}

/**
 * Backend-enforced authentication + RBAC. Role and account status are always re-read
 * from the database so a demoted / blocked user loses access immediately.
 */
export const auth = (...requiredRoles: Role[]) =>
    catchAsync(async (req: Request, _res: Response, next: NextFunction) => {
        const token = extractToken(req)
        if (!token) throw new AppError(401, 'You are not logged in. Please log in to access this resource.')

        const verified = jwtUtils.verifyToken(token, config.jwt_access_secret)
        if (!verified.success) throw new AppError(401, 'Invalid or expired access token.')

        const user = await prisma.user.findUnique({ where: { id: verified.data.userId } })
        if (!user || user.isDeleted || user.status === UserStatus.DELETED) {
            throw new AppError(401, 'User not found. Please log in again.')
        }
        if (user.status === UserStatus.BLOCKED) throw new AppError(403, 'Your account has been blocked.')

        if (requiredRoles.length && !requiredRoles.includes(user.role)) {
            throw new AppError(403, "Forbidden. You don't have permission to access this resource.")
        }

        req.user = { email: user.email, name: user.name, userId: user.id, role: user.role }
        next()
    })
