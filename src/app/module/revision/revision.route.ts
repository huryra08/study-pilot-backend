import { Router } from 'express'
import { auth } from '../../middleware/checkAuth'
import { aiLimiter } from '../../middleware/rateLimit'
import { validateRequest } from '../../middleware/validateRequest'
import { RevisionController } from './revision.controller'
import { RevisionValidation as V } from './revision.validation'

const router = Router()
router.use(auth())

router.post('/', aiLimiter, validateRequest({ body: V.generate }), RevisionController.generate)
router.get('/', validateRequest({ query: V.list }), RevisionController.list)
router.patch('/tasks/:id', validateRequest({ params: V.idParam, body: V.taskStatus }), RevisionController.updateTask)
router.get('/:id', validateRequest({ params: V.idParam }), RevisionController.getOne)
router.delete('/:id', validateRequest({ params: V.idParam }), RevisionController.remove)

export const RevisionRoutes = router
