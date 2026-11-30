import { Router } from 'express'
import { auth } from '../../middleware/checkAuth'
import { validateRequest } from '../../middleware/validateRequest'
import { SearchController } from './search.controller'
import { SearchValidation } from './search.validation'

const router = Router()
router.get('/', auth(), validateRequest({ query: SearchValidation.query }), SearchController.globalSearch)

export const SearchRoutes = router
