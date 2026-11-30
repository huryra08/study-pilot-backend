import { Request, Response } from 'express'
import httpStatus from 'http-status'
import { catchAsync } from '../../utils/catchAsync'
import { sendResponse } from '../../utils/sendResponse'
import { IRequestUser } from '../auth/auth.interface'
import { AdminService } from './admin.service'

const actor = (req: Request) => req.user as IRequestUser
const q = (req: Request) => req.validatedQuery as never

const stats = catchAsync(async (_req: Request, res: Response) => {
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Stats fetched', data: await AdminService.stats() })
})

const aiUsage = catchAsync(async (req: Request, res: Response) => {
    const { items, meta } = await AdminService.aiUsage(q(req))
    sendResponse(res, { statusCode: httpStatus.OK, message: 'AI usage fetched', data: items, meta })
})

const listUsers = catchAsync(async (req: Request, res: Response) => {
    const { items, meta } = await AdminService.listUsers(q(req))
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Users fetched', data: items, meta })
})

const setStatus = catchAsync(async (req: Request, res: Response) => {
    const data = await AdminService.setStatus(actor(req), req.params.id as string, req.body.status)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'User status updated', data })
})

const setRole = catchAsync(async (req: Request, res: Response) => {
    const data = await AdminService.setRole(actor(req), req.params.id as string, req.body.role)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'User role updated', data })
})

const setAiLimit = catchAsync(async (req: Request, res: Response) => {
    const data = await AdminService.setAiLimit(actor(req), req.params.id as string, req.body.dailyAiLimit)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'AI limit updated', data })
})

const deleteUser = catchAsync(async (req: Request, res: Response) => {
    await AdminService.deleteUser(actor(req), req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'User deleted' })
})

const listNotes = catchAsync(async (req: Request, res: Response) => {
    const { items, meta } = await AdminService.listNotes(q(req))
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Notes fetched', data: items, meta })
})

const deleteNote = catchAsync(async (req: Request, res: Response) => {
    await AdminService.deleteNote(actor(req), req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Note removed' })
})

const activity = catchAsync(async (req: Request, res: Response) => {
    const { items, meta } = await AdminService.activity(q(req))
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Activity fetched', data: items, meta })
})

export const AdminController = { stats, aiUsage, listUsers, setStatus, setRole, setAiLimit, deleteUser, listNotes, deleteNote, activity }
