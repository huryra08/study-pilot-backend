import multer from 'multer'
import config from '../config'
import { AppError } from '../errors/AppError'

const ALLOWED = new Set([
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'text/markdown',
])

export const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.max_upload_mb * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => {
        if (ALLOWED.has(file.mimetype)) return cb(null, true)
        cb(new AppError(415, 'Unsupported file type. Upload a PDF, DOCX, TXT or MD file.'))
    },
})
