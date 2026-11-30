import { Router } from 'express'
import { auth } from '../../middleware/checkAuth'
import { aiLimiter } from '../../middleware/rateLimit'
import { validateRequest } from '../../middleware/validateRequest'
import { AiController } from './ai.controller'
import { AiValidation as V } from './ai.validation'

const router = Router()
router.use(auth())

router.post('/notes/:noteId/summary', aiLimiter, validateRequest({ params: V.noteIdParam, body: V.summary }), AiController.generateSummary)
router.get('/notes/:noteId/summaries', validateRequest({ params: V.noteIdParam }), AiController.listSummaries)
router.post('/notes/:noteId/flashcards', aiLimiter, validateRequest({ params: V.noteIdParam, body: V.flashcards }), AiController.generateFlashcards)
router.post('/notes/:noteId/quiz', aiLimiter, validateRequest({ params: V.noteIdParam, body: V.quiz }), AiController.generateQuiz)

router.post('/chat', aiLimiter, validateRequest({ body: V.chat }), AiController.chat)
router.get('/chat/sessions', validateRequest({ query: V.sessions }), AiController.listSessions)
router.get('/chat/sessions/:id', validateRequest({ params: V.idParam }), AiController.getSession)
router.delete('/chat/sessions/:id', validateRequest({ params: V.idParam }), AiController.deleteSession)

export const AiRoutes = router
