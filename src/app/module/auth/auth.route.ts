import { Router } from 'express'
import { auth } from '../../middleware/checkAuth'
import { authLimiter } from '../../middleware/rateLimit'
import { validateRequest } from '../../middleware/validateRequest'
import { AuthController } from './auth.controller'
import { AuthValidation } from './auth.validation'

const router = Router()

router.post('/register', authLimiter, validateRequest({ body: AuthValidation.register }), AuthController.register)
router.post('/login', authLimiter, validateRequest({ body: AuthValidation.login }), AuthController.login)
router.post('/refresh-token', AuthController.refresh)
router.post('/logout', AuthController.logout)
router.get('/me', auth(), AuthController.getMe)

router.post('/forgot-password', authLimiter, validateRequest({ body: AuthValidation.forgotPassword }), AuthController.forgotPassword)
router.post('/reset-password', authLimiter, validateRequest({ body: AuthValidation.resetPassword }), AuthController.resetPassword)
router.post('/change-password', auth(), validateRequest({ body: AuthValidation.changePassword }), AuthController.changePassword)
router.post('/verify-email', auth(), authLimiter, validateRequest({ body: AuthValidation.verifyEmail }), AuthController.verifyEmail)
router.post('/resend-verification', auth(), authLimiter, AuthController.resendVerification)

export const AuthRoutes = router
