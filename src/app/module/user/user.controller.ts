import { Request, Response } from 'express'
import httpStatus from 'http-status'
import { catchAsync } from '../../utils/catchAsync'
import { clearAuthCookies } from '../../utils/cookies'
import { sendResponse } from '../../utils/sendResponse'
import { IRequestUser } from '../auth/auth.interface'
import { UserService } from './user.service'

const updateProfile = catchAsync(async (req: Request, res: Response) => {
    const data = await UserService.updateProfile(req.user as IRequestUser, req.body)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Profile updated', data })
})

const deleteAccount = catchAsync(async (req: Request, res: Response) => {
    await UserService.deleteAccount(req.user as IRequestUser)
    clearAuthCookies(res)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Account deleted' })
})

export const UserController = { updateProfile, deleteAccount }
