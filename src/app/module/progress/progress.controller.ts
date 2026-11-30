import { Request, Response } from 'express'
import httpStatus from 'http-status'
import { catchAsync } from '../../utils/catchAsync'
import { sendResponse } from '../../utils/sendResponse'
import { ProgressService } from './progress.service'

const overview = catchAsync(async (req: Request, res: Response) => {
    const data = await ProgressService.overview(req.user!.userId)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Progress fetched', data })
})

const today = catchAsync(async (req: Request, res: Response) => {
    const data = await ProgressService.today(req.user!.userId)
    sendResponse(res, { statusCode: httpStatus.OK, message: "Today's study plan fetched", data })
})

export const ProgressController = { overview, today }
