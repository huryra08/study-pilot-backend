import { Request, Response } from 'express'
import httpStatus from 'http-status'
import { catchAsync } from '../../utils/catchAsync'
import { sendResponse } from '../../utils/sendResponse'
import { AiService } from '../ai/ai.service'
import { RevisionService } from './revision.service'

const generate = catchAsync(async (req: Request, res: Response) => {
    const data = await AiService.generateRevisionPlan(req.user!.userId, req.body)
    sendResponse(res, { statusCode: httpStatus.CREATED, message: 'Revision plan generated', data })
})

const list = catchAsync(async (req: Request, res: Response) => {
    const { items, meta } = await RevisionService.list(req.user!.userId, req.validatedQuery as never)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Revision plans fetched', data: items, meta })
})

const getOne = catchAsync(async (req: Request, res: Response) => {
    const data = await RevisionService.getOne(req.user!.userId, req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Revision plan fetched', data })
})

const updateTask = catchAsync(async (req: Request, res: Response) => {
    const data = await RevisionService.updateTask(req.user!.userId, req.params.id as string, req.body.status)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Task updated', data })
})

const remove = catchAsync(async (req: Request, res: Response) => {
    await RevisionService.remove(req.user!.userId, req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Revision plan deleted' })
})

export const RevisionController = { generate, list, getOne, updateTask, remove }
