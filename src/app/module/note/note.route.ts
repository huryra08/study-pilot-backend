import { Router } from 'express'
import { auth } from '../../middleware/checkAuth'
import { upload } from '../../middleware/upload'
import { validateRequest } from '../../middleware/validateRequest'
import { NoteController } from './note.controller'
import { NoteValidation as V } from './note.validation'

const router = Router()
router.use(auth())

// Field name for the file is "file"; title/subjectId/text are form fields.
router.post('/', upload.single('file'), validateRequest({ body: V.create }), NoteController.create)
router.get('/', validateRequest({ query: V.list }), NoteController.list)
router.get('/:id', validateRequest({ params: V.idParam }), NoteController.getOne)
router.patch('/:id', validateRequest({ params: V.idParam, body: V.update }), NoteController.update)
router.delete('/:id', validateRequest({ params: V.idParam }), NoteController.remove)

export const NoteRoutes = router
