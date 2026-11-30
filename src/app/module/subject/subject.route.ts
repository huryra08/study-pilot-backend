import { Router } from 'express'
import { auth } from '../../middleware/checkAuth'
import { validateRequest } from '../../middleware/validateRequest'
import { SubjectController } from './subject.controller'
import { SubjectValidation as V } from './subject.validation'

const router = Router()
router.use(auth())

router.post('/', validateRequest({ body: V.create }), SubjectController.create)
router.get('/', validateRequest({ query: V.list }), SubjectController.list)
router.get('/:id', validateRequest({ params: V.idParam }), SubjectController.getOne)
router.patch('/:id', validateRequest({ params: V.idParam, body: V.update }), SubjectController.update)
router.delete('/:id', validateRequest({ params: V.idParam }), SubjectController.remove)

export const SubjectRoutes = router
