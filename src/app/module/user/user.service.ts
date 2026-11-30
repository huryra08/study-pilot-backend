import { prisma } from '../../lib/prisma'
import { logActivity } from '../../lib/activity'
import { IRequestUser } from '../auth/auth.interface'

const updateProfile = async (user: IRequestUser, payload: { name: string }) => {
    const updated = await prisma.user.update({
        where: { id: user.userId },
        data: { name: payload.name },
        omit: { password: true, failedLoginAttempts: true, lockedUntil: true },
    })
    return updated
}

const deleteAccount = async (user: IRequestUser) => {
    await prisma.$transaction([
        prisma.user.update({
            where: { id: user.userId },
            data: { isDeleted: true, deletedAt: new Date(), status: 'DELETED' },
        }),
        prisma.refreshToken.updateMany({ where: { userId: user.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ])
    await logActivity(user.userId, 'ACCOUNT_DELETED', 'User', user.userId)
}

export const UserService = { updateProfile, deleteAccount }
