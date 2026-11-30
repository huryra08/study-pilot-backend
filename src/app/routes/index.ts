import { Router } from 'express'
import { AdminRoutes } from '../module/admin/admin.route'
import { AiRoutes } from '../module/ai/ai.route'
import { AuthRoutes } from '../module/auth/auth.route'
import { FlashcardRoutes } from '../module/flashcard/flashcard.route'
import { NoteRoutes } from '../module/note/note.route'
import { ProgressRoutes } from '../module/progress/progress.route'
import { QuizRoutes } from '../module/quiz/quiz.route'
import { RevisionRoutes } from '../module/revision/revision.route'
import { SearchRoutes } from '../module/search/search.route'
import { SubjectRoutes } from '../module/subject/subject.route'
import { UserRoutes } from '../module/user/user.route'

const router = Router()

router.use('/auth', AuthRoutes)
router.use('/users', UserRoutes)
router.use('/subjects', SubjectRoutes)
router.use('/notes', NoteRoutes)
router.use('/ai', AiRoutes)
router.use('/flashcards', FlashcardRoutes)
router.use('/quizzes', QuizRoutes)
router.use('/revision-plans', RevisionRoutes)
router.use('/progress', ProgressRoutes)
router.use('/search', SearchRoutes)
router.use('/admin', AdminRoutes)

export default router
