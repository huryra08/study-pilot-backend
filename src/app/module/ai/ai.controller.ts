import { Request, Response } from 'express'
import httpStatus from 'http-status'
import { catchAsync } from '../../utils/catchAsync'
import { sendResponse } from '../../utils/sendResponse'
import { AiService } from './ai.service'

const generateSummary = catchAsync(async (req: Request, res: Response) => {
    const data = await AiService.generateSummary(req.user!.userId, req.params.noteId as string, req.body.style)
    sendResponse(res, { statusCode: httpStatus.CREATED, message: 'Summary generated', data })
})

const listSummaries = catchAsync(async (req: Request, res: Response) => {
    const data = await AiService.listSummaries(req.user!.userId, req.params.noteId as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Summaries fetched', data })
})

const generateFlashcards = catchAsync(async (req: Request, res: Response) => {
    const data = await AiService.generateFlashcards(req.user!.userId, req.params.noteId as string, req.body.count)
    sendResponse(res, { statusCode: httpStatus.CREATED, message: 'Flashcards generated', data })
})

const generateQuiz = catchAsync(async (req: Request, res: Response) => {
    const data = await AiService.generateQuiz(req.user!.userId, req.params.noteId as string, req.body.count, req.body.difficulty)
    sendResponse(res, { statusCode: httpStatus.CREATED, message: 'Quiz generated', data })
})

const chat = catchAsync(async (req: Request, res: Response) => {
    const data = await AiService.chat(req.user!.userId, req.body)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Answer generated', data })
})

const listSessions = catchAsync(async (req: Request, res: Response) => {
    const { items, meta } = await AiService.listSessions(req.user!.userId, req.validatedQuery as never)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Chat sessions fetched', data: items, meta })
})

const getSession = catchAsync(async (req: Request, res: Response) => {
    const data = await AiService.getSession(req.user!.userId, req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Chat session fetched', data })
})

const deleteSession = catchAsync(async (req: Request, res: Response) => {
    await AiService.deleteSession(req.user!.userId, req.params.id as string)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Chat session deleted' })
})

export const AiController = {
    generateSummary,
    listSummaries,
    generateFlashcards,
    generateQuiz,
    chat,
    listSessions,
    getSession,
    deleteSession,
}
