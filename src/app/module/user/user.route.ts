import { Router } from 'express'
import { auth } from '../../middleware/checkAuth'
import { validateRequest } from '../../middleware/validateRequest'
import { UserController } from './user.controller'
import { UserValidation } from './user.validation'

const router = Router()

router.patch('/me', auth(), validateRequest({ body: UserValidation.updateProfile }), UserController.updateProfile)
router.delete('/me', auth(), UserController.deleteAccount)

export const UserRoutes = router
