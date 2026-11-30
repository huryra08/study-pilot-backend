import { Request, Response } from 'express'
import httpStatus from 'http-status'
import { catchAsync } from '../../utils/catchAsync'
import { sendResponse } from '../../utils/sendResponse'
import { FlashcardService } from './flashcard.service'

const create = catchAsync(async (req: Request, res: Response) => {
    const data = await FlashcardService.create(req.user!.userId, req.body)
    sendResponse(res, { statusCode: httpStatus.CREATED, message: 'Flashcard created', data })
})

const list = catchAsync(async (req: Request, res: Response) => {
    const { items, meta } = await FlashcardService.list(req.user!.userId, req.validatedQuery as never)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Flashcards fetched', data: items, meta })
})

const update = catchAsync(async (req: Request, res: Response) => {
    const data = await FlashcardService.update(req.user!.userId, req.params.id as string, req.body)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Flashcard updated', data })
})

const review = catchAsync(async (req: Request, res: Response) => {
    const data = await FlashcardService.review(req.user!.userId, req.params.id as string, req.body.correct)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Review recorded', data })
})

const remove = catchAsync(async (req: Request, res: Response) => {
    await FlashcardService.remove(req.user!.userId, req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Flashcard deleted' })
})

export const FlashcardController = { create, list, update, review, remove }
