import { Router } from 'express'
import { auth } from '../../middleware/checkAuth'
import { ProgressController } from './progress.controller'

const router = Router()
router.use(auth())

router.get('/overview', ProgressController.overview)
router.get('/today', ProgressController.today)

export const ProgressRoutes = router
