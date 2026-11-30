import { describe, expect, it } from 'vitest'
import { chunkText } from '../src/app/ai/chunker'
import { parseJsonLoose } from '../src/app/ai/gemini.client'
import { clip, summaryPrompt } from '../src/app/ai/prompts'
import { quizOutputSchema, revisionOutputSchema, flashcardsOutputSchema } from '../src/app/ai/schemas'
import { cosineSimilarity, topK } from '../src/app/ai/similarity'

describe('structured AI output validation', () => {
    const validQuiz = {
        title: 'Cell Biology',
        questions: [{ question: 'What is the powerhouse of the cell?', options: ['Nucleus', 'Mitochondria'], correctIndex: 1 }],
    }
    it('accepts a valid quiz and defaults type to MCQ', () => {
        expect(quizOutputSchema.parse(validQuiz).questions[0].type).toBe('MCQ')
    })
    it('rejects correctIndex outside the options', () => {
        const bad = { ...validQuiz, questions: [{ ...validQuiz.questions[0], correctIndex: 5 }] }
        expect(quizOutputSchema.safeParse(bad).success).toBe(false)
    })
    it('rejects empty flashcards and malformed revision dates', () => {
        expect(flashcardsOutputSchema.safeParse({ flashcards: [] }).success).toBe(false)
        expect(revisionOutputSchema.safeParse({ tasks: [{ date: '3 May', topic: 'x1', activity: 'read', minutes: 30 }] }).success).toBe(false)
    })
    it('parses JSON wrapped in markdown fences', () => {
        expect(parseJsonLoose('```json\n{"a":1}\n```')).toEqual({ a: 1 })
    })
})

describe('prompt safety', () => {
    it('wraps notes in tags and clips overly long input', () => {
        expect(summaryPrompt('T', 'body', 'concise')).toContain('<notes>')
        expect(clip('x'.repeat(50_000)).length).toBe(24_000)
    })
})

describe('chunking', () => {
    it('returns a single chunk for short text and none for empty', () => {
        expect(chunkText('Short note.')).toEqual(['Short note.'])
        expect(chunkText('   ')).toEqual([])
    })
    it('splits long text into bounded chunks without losing content', () => {
        const text = Array.from({ length: 80 }, (_, i) => `Paragraph ${i}. ${'word '.repeat(40)}`).join('\n\n')
        const chunks = chunkText(text, 1000, 100)
        expect(chunks.length).toBeGreaterThan(3)
        expect(Math.max(...chunks.map((c) => c.length))).toBeLessThanOrEqual(1300)
        expect(chunks.join(' ')).toContain('Paragraph 79')
    })
})

describe('semantic ranking', () => {
    it('cosine similarity', () => {
        expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1)
        expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0)
        expect(cosineSimilarity([0, 0], [1, 1])).toBe(0)
    })
    it('topK returns the closest chunks first', () => {
        const items = [
            { id: 'far', embedding: [0, 1] },
            { id: 'near', embedding: [1, 0.1] },
            { id: 'mid', embedding: [1, 1] },
        ]
        expect(topK([1, 0], items, 2).map((r) => r.item.id)).toEqual(['near', 'mid'])
    })
})
