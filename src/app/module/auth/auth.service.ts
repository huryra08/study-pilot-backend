import bcrypt from 'bcryptjs'
import { randomUUID } from 'crypto'
import { OtpPurpose, Role, UserStatus } from '../../../generated/prisma/enums'
import { User } from '../../../generated/prisma/client'
import config from '../../config'
import { AppError } from '../../errors/AppError'
import { logActivity } from '../../lib/activity'
import { sendMail } from '../../lib/mailer'
import { prisma } from '../../lib/prisma'
import { generateOtp, randomToken, sha256 } from '../../utils/crypto'
import { jwtUtils } from '../../utils/jwt'
import { IClientInfo, IRequestUser } from './auth.interface'

const MAX_FAILED_LOGINS = 5
const LOCK_MINUTES = 15
const OTP_TTL_MIN = 10
const MAX_OTP_ATTEMPTS = 5
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000

const publicUser = (user: User) => {
    const { password: _p, failedLoginAttempts: _f, lockedUntil: _l, ...rest } = user
    return rest
}

const issueTokens = async (user: User, client: IClientInfo, family: string = randomUUID()) => {
    const payload = { userId: user.id, role: user.role }
    const accessToken = jwtUtils.createToken(payload, config.jwt_access_secret, config.jwt_access_expires_in)
    // jti makes every refresh token unique so its hash can be tracked and rotated.
    const refreshToken = jwtUtils.createToken(
        { ...payload, family, jti: randomToken(16) },
        config.jwt_refresh_secret,
        config.jwt_refresh_expires_in,
    )
    await prisma.refreshToken.create({
        data: {
            tokenHash: sha256(refreshToken),
            family,
            userId: user.id,
            expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
            userAgent: client.userAgent?.slice(0, 250),
            ipAddress: client.ipAddress,
        },
    })
    return { accessToken, refreshToken }
}

const createOtp = async (userId: string, purpose: OtpPurpose) => {
    const code = generateOtp()
    await prisma.otp.updateMany({ where: { userId, purpose, usedAt: null }, data: { usedAt: new Date() } })
    await prisma.otp.create({
        data: { userId, purpose, codeHash: sha256(code), expiresAt: new Date(Date.now() + OTP_TTL_MIN * 60_000) },
    })
    return code
}

const consumeOtp = async (userId: string, purpose: OtpPurpose, code: string) => {
    const otp = await prisma.otp.findFirst({
        where: { userId, purpose, usedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
    })
    if (!otp || otp.attempts >= MAX_OTP_ATTEMPTS) throw new AppError(400, 'Invalid or expired code')
    if (otp.codeHash !== sha256(code)) {
        await prisma.otp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } })
        throw new AppError(400, 'Invalid or expired code')
    }
    await prisma.otp.update({ where: { id: otp.id }, data: { usedAt: new Date() } })
}

const register = async (payload: { name: string; email: string; password: string }, client: IClientInfo) => {
    const exists = await prisma.user.findUnique({ where: { email: payload.email } })
    if (exists) throw new AppError(409, 'An account with this email already exists')

    const user = await prisma.user.create({
        data: {
            name: payload.name,
            email: payload.email,
            password: await bcrypt.hash(payload.password, config.bcrypt_salt_rounds),
            role: Role.USER,
        },
    })

    const code = await createOtp(user.id, OtpPurpose.EMAIL_VERIFICATION)
    void sendMail(user.email, 'Verify your StudyPilot email', `Your verification code is ${code}. It expires in ${OTP_TTL_MIN} minutes.`).catch(() => undefined)
    await logActivity(user.id, 'USER_REGISTERED', 'User', user.id)

    const tokens = await issueTokens(user, client)
    return { user: publicUser(user), ...tokens }
}

const login = async (payload: { email: string; password: string }, client: IClientInfo) => {
    const user = await prisma.user.findUnique({ where: { email: payload.email } })
    // Same message for unknown user / wrong password avoids account enumeration.
    const invalid = new AppError(401, 'Invalid email or password')
    if (!user || user.isDeleted || user.status === UserStatus.DELETED) throw invalid

    if (user.lockedUntil && user.lockedUntil > new Date()) {
        throw new AppError(423, 'Account temporarily locked after too many failed attempts. Try again later.')
    }
    if (user.status === UserStatus.BLOCKED) throw new AppError(403, 'Your account has been blocked.')

    const ok = await bcrypt.compare(payload.password, user.password)
    if (!ok) {
        const attempts = user.failedLoginAttempts + 1
        const lock = attempts >= MAX_FAILED_LOGINS
        await prisma.user.update({
            where: { id: user.id },
            data: {
                failedLoginAttempts: lock ? 0 : attempts,
                lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
            },
        })
        throw invalid
    }

    const updated = await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    })
    await logActivity(user.id, 'USER_LOGIN', 'User', user.id)
    const tokens = await issueTokens(updated, client)
    return { user: publicUser(updated), ...tokens }
}

const refresh = async (token: string, client: IClientInfo) => {
    const verified = jwtUtils.verifyToken(token, config.jwt_refresh_secret)
    if (!verified.success) throw new AppError(401, 'Invalid refresh token')

    const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } })
    if (!stored) throw new AppError(401, 'Invalid refresh token')

    if (stored.revokedAt) {
        // A rotated token was replayed: assume theft and kill the whole token family.
        await prisma.refreshToken.updateMany({ where: { family: stored.family, revokedAt: null }, data: { revokedAt: new Date() } })
        throw new AppError(401, 'Refresh token reuse detected. Please log in again.')
    }
    if (stored.expiresAt < new Date()) throw new AppError(401, 'Refresh token expired')

    const user = await prisma.user.findUnique({ where: { id: stored.userId } })
    if (!user || user.isDeleted || user.status !== UserStatus.ACTIVE) throw new AppError(401, 'User is inactive or not found')

    await prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } })
    return issueTokens(user, client, stored.family)
}

const logout = async (token?: string) => {
    if (!token) return
    const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } })
    if (stored) {
        await prisma.refreshToken.updateMany({ where: { family: stored.family, revokedAt: null }, data: { revokedAt: new Date() } })
    }
}

const getMe = async (user: IRequestUser) => {
    const found = await prisma.user.findUnique({ where: { id: user.userId } })
    if (!found) throw new AppError(404, 'User not found')
    return publicUser(found)
}

const forgotPassword = async (email: string) => {
    const user = await prisma.user.findUnique({ where: { email } })
    // Always succeed from the caller's view to avoid revealing which emails exist.
    if (!user || user.isDeleted || user.status !== UserStatus.ACTIVE) return
    const code = await createOtp(user.id, OtpPurpose.PASSWORD_RESET)
    await sendMail(user.email, 'Reset your StudyPilot password', `Your password reset code is ${code}. It expires in ${OTP_TTL_MIN} minutes. If you did not request this, ignore this email.`).catch(() => undefined)
}

const resetPassword = async (payload: { email: string; otp: string; newPassword: string }) => {
    const user = await prisma.user.findUnique({ where: { email: payload.email } })
    if (!user) throw new AppError(400, 'Invalid or expired code')
    await consumeOtp(user.id, OtpPurpose.PASSWORD_RESET, payload.otp)

    await prisma.$transaction([
        prisma.user.update({
            where: { id: user.id },
            data: {
                password: await bcrypt.hash(payload.newPassword, config.bcrypt_salt_rounds),
                failedLoginAttempts: 0,
                lockedUntil: null,
                needPasswordChange: false,
            },
        }),
        // Revoke every session after a password reset.
        prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ])
    await logActivity(user.id, 'PASSWORD_RESET', 'User', user.id)
}

const changePassword = async (user: IRequestUser, payload: { currentPassword: string; newPassword: string }) => {
    const found = await prisma.user.findUnique({ where: { id: user.userId } })
    if (!found) throw new AppError(404, 'User not found')
    if (!(await bcrypt.compare(payload.currentPassword, found.password))) {
        throw new AppError(400, 'Current password is incorrect')
    }
    await prisma.$transaction([
        prisma.user.update({
            where: { id: found.id },
            data: { password: await bcrypt.hash(payload.newPassword, config.bcrypt_salt_rounds), needPasswordChange: false },
        }),
        prisma.refreshToken.updateMany({ where: { userId: found.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ])
    await logActivity(found.id, 'PASSWORD_CHANGED', 'User', found.id)
}

const verifyEmail = async (user: IRequestUser, otp: string) => {
    await consumeOtp(user.userId, OtpPurpose.EMAIL_VERIFICATION, otp)
    await prisma.user.update({ where: { id: user.userId }, data: { emailVerified: true } })
}

const resendVerification = async (user: IRequestUser) => {
    const found = await prisma.user.findUnique({ where: { id: user.userId } })
    if (!found) throw new AppError(404, 'User not found')
    if (found.emailVerified) throw new AppError(400, 'Email already verified')
    const code = await createOtp(found.id, OtpPurpose.EMAIL_VERIFICATION)
    await sendMail(found.email, 'Verify your StudyPilot email', `Your verification code is ${code}. It expires in ${OTP_TTL_MIN} minutes.`).catch(() => undefined)
}

export const AuthService = {
    register,
    login,
    refresh,
    logout,
    getMe,
    forgotPassword,
    resetPassword,
    changePassword,
    verifyEmail,
    resendVerification,
}
