import mammoth from 'mammoth'
import { extractText as extractPdfText } from 'unpdf'
import { NoteSourceType } from '../../generated/prisma/enums'
import { AppError } from '../errors/AppError'

export const MAX_TEXT_CHARS = 200_000

export const sourceTypeFromMime = (mime: string): NoteSourceType => {
    if (mime === 'application/pdf') return NoteSourceType.PDF
    if (mime.includes('wordprocessingml')) return NoteSourceType.DOCX
    return NoteSourceType.TEXT
}

export const normalizeText = (text: string) =>
    // eslint-disable-next-line no-control-regex
    text.replace(/\u0000/g, '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()

/** Extracts plain text from an uploaded file. Verifies magic bytes, not just the client's MIME type. */
export const extractTextFromFile = async (buffer: Buffer, mime: string): Promise<string> => {
    let text = ''
    try {
        if (mime === 'application/pdf') {
            if (buffer.subarray(0, 4).toString() !== '%PDF') throw new AppError(400, 'File is not a valid PDF')
            const result = await extractPdfText(new Uint8Array(buffer), { mergePages: true })
            text = result.text
        } else if (mime.includes('wordprocessingml')) {
            if (buffer.subarray(0, 2).toString() !== 'PK') throw new AppError(400, 'File is not a valid DOCX')
            text = (await mammoth.extractRawText({ buffer })).value
        } else {
            text = buffer.toString('utf8')
        }
    } catch (error) {
        if (error instanceof AppError) throw error
        throw new AppError(422, 'Could not read text from this file. It may be corrupted or password protected.')
    }

    text = normalizeText(text)
    if (text.length < 20) {
        throw new AppError(422, 'No readable text found. Scanned/image-only documents are not supported yet.')
    }
    return text.slice(0, MAX_TEXT_CHARS)
}

export const countWords = (text: string) => (text.match(/\S+/g) ?? []).length
