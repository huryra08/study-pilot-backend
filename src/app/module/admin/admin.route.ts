import { Router } from 'express'
import { Role } from '../../../generated/prisma/enums'
import { auth } from '../../middleware/checkAuth'
import { validateRequest } from '../../middleware/validateRequest'
import { AdminController } from './admin.controller'
import { AdminValidation as V } from './admin.validation'

const router = Router()
router.use(auth(Role.ADMIN, Role.SUPER_ADMIN))

router.get('/stats', AdminController.stats)
router.get('/ai-usage', validateRequest({ query: V.aiUsage }), AdminController.aiUsage)
router.get('/activity', validateRequest({ query: V.activity }), AdminController.activity)

router.get('/users', validateRequest({ query: V.users }), AdminController.listUsers)
router.patch('/users/:id/status', validateRequest({ params: V.idParam, body: V.status }), AdminController.setStatus)
router.patch('/users/:id/role', validateRequest({ params: V.idParam, body: V.role }), AdminController.setRole)
router.patch('/users/:id/ai-limit', validateRequest({ params: V.idParam, body: V.aiLimit }), AdminController.setAiLimit)
router.delete('/users/:id', validateRequest({ params: V.idParam }), AdminController.deleteUser)

router.get('/notes', validateRequest({ query: V.notes }), AdminController.listNotes)
router.delete('/notes/:id', validateRequest({ params: V.idParam }), AdminController.deleteNote)

export const AdminRoutes = router
