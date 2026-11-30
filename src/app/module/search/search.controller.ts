import { Request, Response } from 'express'
import httpStatus from 'http-status'
import { catchAsync } from '../../utils/catchAsync'
import { sendResponse } from '../../utils/sendResponse'
import { SearchService } from './search.service'

const globalSearch = catchAsync(async (req: Request, res: Response) => {
    const { q, limit } = req.validatedQuery as { q: string; limit: number }
    const data = await SearchService.globalSearch(req.user!.userId, q, limit)
    sendResponse(res, { statusCode: httpStatus.OK, message: 'Search results', data })
})

export const SearchController = { globalSearch }
