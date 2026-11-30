import { Request, Response } from 'express'
import httpStatus from 'http-status'
import { catchAsync } from '../../utils/catchAsync'
import { sendResponse } from '../../utils/sendResponse'
import { SubjectService } from './subject.service'

const create = catchAsync(async (req: Request, res: Response) => {
    const data = await SubjectService.create(req.user!.userId, req.body)
    sendResponse(res, { statusCode: httpStatus.CREATED, message: 'Subject created', data })
})

const list = catchAsync(async (req: Request, res: Response) => {
    const { items, meta } = await SubjectService.list(req.user!.userId, req.validatedQuery as never)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Subjects fetched', data: items, meta })
})

const getOne = catchAsync(async (req: Request, res: Response) => {
    const data = await SubjectService.getOne(req.user!.userId, req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Subject fetched', data })
})

const update = catchAsync(async (req: Request, res: Response) => {
    const data = await SubjectService.update(req.user!.userId, req.params.id as string, req.body)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Subject updated', data })
})

const remove = catchAsync(async (req: Request, res: Response) => {
    await SubjectService.remove(req.user!.userId, req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Subject deleted' })
})

export const SubjectController = { create, list, getOne, update, remove }
