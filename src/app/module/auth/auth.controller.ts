import { Request, Response } from 'express'
import httpStatus from 'http-status'
import { AppError } from '../../errors/AppError'
import { catchAsync } from '../../utils/catchAsync'
import { clearAuthCookies, setAuthCookies } from '../../utils/cookies'
import { sendResponse } from '../../utils/sendResponse'
import { IRequestUser } from './auth.interface'
import { AuthService } from './auth.service'

const client = (req: Request) => ({ userAgent: req.headers['user-agent'], ipAddress: req.ip })

const register = catchAsync(async (req: Request, res: Response) => {
    const { user, accessToken, refreshToken } = await AuthService.register(req.body, client(req))
    setAuthCookies(res, accessToken, refreshToken)
    sendResponse(res, { statusCode: httpStatus.CREATED, message: 'Registered successfully', data: { user } })
})

const login = catchAsync(async (req: Request, res: Response) => {
    const { user, accessToken, refreshToken } = await AuthService.login(req.body, client(req))
    setAuthCookies(res, accessToken, refreshToken)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Logged in successfully', data: { user } })
})

const refresh = catchAsync(async (req: Request, res: Response) => {
    const token = req.cookies?.refreshToken
    if (!token) throw new AppError(401, 'Refresh token is missing')
    const { accessToken, refreshToken } = await AuthService.refresh(token, client(req))
    setAuthCookies(res, accessToken, refreshToken)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Session refreshed' })
})

const logout = catchAsync(async (req: Request, res: Response) => {
    await AuthService.logout(req.cookies?.refreshToken)
    clearAuthCookies(res)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Logged out successfully' })
})

const getMe = catchAsync(async (req: Request, res: Response) => {
    const data = await AuthService.getMe(req.user as IRequestUser)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Profile fetched', data })
})

const forgotPassword = catchAsync(async (req: Request, res: Response) => {
    await AuthService.forgotPassword(req.body.email)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'If that email exists, a reset code has been sent' })
})

const resetPassword = catchAsync(async (req: Request, res: Response) => {
    await AuthService.resetPassword(req.body)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Password reset successfully. Please log in.' })
})

const changePassword = catchAsync(async (req: Request, res: Response) => {
    await AuthService.changePassword(req.user as IRequestUser, req.body)
    clearAuthCookies(res)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Password changed. Please log in again.' })
})

const verifyEmail = catchAsync(async (req: Request, res: Response) => {
    await AuthService.verifyEmail(req.user as IRequestUser, req.body.otp)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Email verified' })
})

const resendVerification = catchAsync(async (req: Request, res: Response) => {
    await AuthService.resendVerification(req.user as IRequestUser)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Verification code sent' })
})

export const AuthController = {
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
