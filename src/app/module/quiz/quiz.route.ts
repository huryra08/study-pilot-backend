import { Router } from 'express'
import { auth } from '../../middleware/checkAuth'
import { validateRequest } from '../../middleware/validateRequest'
import { QuizController } from './quiz.controller'
import { QuizValidation as V } from './quiz.validation'

const router = Router()
router.use(auth())

router.get('/', validateRequest({ query: V.list }), QuizController.list)
router.get('/attempts/:id', validateRequest({ params: V.idParam }), QuizController.getAttempt)
router.get('/:id', validateRequest({ params: V.idParam }), QuizController.getOne)
router.post('/:id/attempts', validateRequest({ params: V.idParam, body: V.attempt }), QuizController.submitAttempt)
router.get('/:id/attempts', validateRequest({ params: V.idParam }), QuizController.listAttempts)
router.delete('/:id', validateRequest({ params: V.idParam }), QuizController.remove)

export const QuizRoutes = router
