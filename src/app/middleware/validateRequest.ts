import { NextFunction, Request, Response } from 'express'
import { ZodType } from 'zod'

type Schemas = { body?: ZodType; query?: ZodType; params?: ZodType }

// Validates and replaces body/query/params with the parsed (sanitised, coerced) values.
export const validateRequest = (schemas: Schemas) => (req: Request, _res: Response, next: NextFunction) => {
    try {
        if (schemas.body) req.body = schemas.body.parse(req.body ?? {})
        if (schemas.params) Object.assign(req.params, schemas.params.parse(req.params))
        if (schemas.query) {
            // Express 5 makes req.query a getter; stash parsed values on a custom property.
            req.validatedQuery = schemas.query.parse(req.query) as Record<string, unknown>
        }
        next()
    } catch (error) {
        next(error)
    }
}

declare global {
    namespace Express {
        interface Request {
            validatedQuery?: Record<string, unknown>
        }
    }
}
