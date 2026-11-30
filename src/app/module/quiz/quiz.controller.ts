import { Request, Response } from 'express'
import httpStatus from 'http-status'
import { catchAsync } from '../../utils/catchAsync'
import { sendResponse } from '../../utils/sendResponse'
import { QuizService } from './quiz.service'

const list = catchAsync(async (req: Request, res: Response) => {
    const { items, meta } = await QuizService.list(req.user!.userId, req.validatedQuery as never)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Quizzes fetched', data: items, meta })
})

const getOne = catchAsync(async (req: Request, res: Response) => {
    const data = await QuizService.getForTaking(req.user!.userId, req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Quiz fetched', data })
})

const submitAttempt = catchAsync(async (req: Request, res: Response) => {
    const data = await QuizService.submitAttempt(req.user!.userId, req.params.id as string, req.body.answers)
    sendResponse(res, { statusCode: httpStatus.CREATED, message: 'Quiz scored', data })
})

const listAttempts = catchAsync(async (req: Request, res: Response) => {
    const data = await QuizService.listAttempts(req.user!.userId, req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Attempts fetched', data })
})

const getAttempt = catchAsync(async (req: Request, res: Response) => {
    const data = await QuizService.getAttempt(req.user!.userId, req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Attempt fetched', data })
})

const remove = catchAsync(async (req: Request, res: Response) => {
    await QuizService.remove(req.user!.userId, req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Quiz deleted' })
})

export const QuizController = { list, getOne, submitAttempt, listAttempts, getAttempt, remove }
