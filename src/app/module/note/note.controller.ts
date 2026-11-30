import { Request, Response } from 'express'
import httpStatus from 'http-status'
import { catchAsync } from '../../utils/catchAsync'
import { sendResponse } from '../../utils/sendResponse'
import { NoteService } from './note.service'

const create = catchAsync(async (req: Request, res: Response) => {
    const data = await NoteService.create(req.user!.userId, req.body, req.file)
    sendResponse(res, { statusCode: httpStatus.CREATED, message: 'Note created and text extracted', data })
})

const list = catchAsync(async (req: Request, res: Response) => {
    const { items, meta } = await NoteService.list(req.user!.userId, req.validatedQuery as never)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Notes fetched', data: items, meta })
})

const getOne = catchAsync(async (req: Request, res: Response) => {
    const data = await NoteService.getOne(req.user!.userId, req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Note fetched', data })
})

const update = catchAsync(async (req: Request, res: Response) => {
    const data = await NoteService.update(req.user!.userId, req.params.id as string, req.body)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Note updated', data })
})

const remove = catchAsync(async (req: Request, res: Response) => {
    await NoteService.remove(req.user!.userId, req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Note deleted' })
})

export const NoteController = { create, list, getOne, update, remove }
