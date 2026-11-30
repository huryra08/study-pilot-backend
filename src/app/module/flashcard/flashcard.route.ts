import { Router } from 'express'
import { auth } from '../../middleware/checkAuth'
import { validateRequest } from '../../middleware/validateRequest'
import { FlashcardController } from './flashcard.controller'
import { FlashcardValidation as V } from './flashcard.validation'

const router = Router()
router.use(auth())

router.post('/', validateRequest({ body: V.create }), FlashcardController.create)
router.get('/', validateRequest({ query: V.list }), FlashcardController.list)
router.patch('/:id', validateRequest({ params: V.idParam, body: V.update }), FlashcardController.update)
router.post('/:id/review', validateRequest({ params: V.idParam, body: V.review }), FlashcardController.review)
router.delete('/:id', validateRequest({ params: V.idParam }), FlashcardController.remove)

export const FlashcardRoutes = router
