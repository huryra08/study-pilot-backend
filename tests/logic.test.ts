import { describe, expect, it } from 'vitest'
import { computeStreak } from '../src/app/module/progress/progress.service'
import { nextBox, nextReviewDate } from '../src/app/module/flashcard/flashcard.service'
import { scoreAttempt } from '../src/app/module/quiz/quiz.service'
import { makeSnippet } from '../src/app/module/search/search.service'
import { jwtUtils } from '../src/app/utils/jwt'
import { buildMeta } from '../src/app/utils/pagination'
import { countWords, normalizeText } from '../src/app/utils/extractText'
import { generateOtp, sha256 } from '../src/app/utils/crypto'

const questions = [
    { id: 'q1', question: 'A?', options: ['a', 'b'], correctIndex: 0, explanation: null },
    { id: 'q2', question: 'B?', options: ['a', 'b'], correctIndex: 1, explanation: 'because' },
    { id: 'q3', question: 'C?', options: ['a', 'b', 'c'], correctIndex: 2, explanation: null },
]

describe('quiz scoring', () => {
    it('scores correct answers and treats unanswered as wrong', () => {
        const r = scoreAttempt(questions, [
            { questionId: 'q1', selectedIndex: 0 },
            { questionId: 'q2', selectedIndex: 0 },
        ])
        expect(r).toMatchObject({ score: 1, total: 3, percentage: 33.3 })
        expect(r.results[2].selectedIndex).toBeNull()
    })
    it('perfect score and empty quiz', () => {
        expect(scoreAttempt(questions, questions.map((q) => ({ questionId: q.id, selectedIndex: q.correctIndex }))).percentage).toBe(100)
        expect(scoreAttempt([], []).percentage).toBe(0)
    })
})

describe('flashcard spaced repetition', () => {
    it('promotes on correct (max box 5) and resets on wrong', () => {
        expect(nextBox(1, true)).toBe(2)
        expect(nextBox(5, true)).toBe(5)
        expect(nextBox(4, false)).toBe(1)
    })
    it('schedules longer intervals for higher boxes', () => {
        const base = new Date('2026-01-01T00:00:00Z')
        expect(nextReviewDate(1, base).toISOString()).toBe('2026-01-02T00:00:00.000Z')
        expect(nextReviewDate(5, base).toISOString()).toBe('2026-01-15T00:00:00.000Z')
    })
})

describe('study streak', () => {
    const now = new Date('2026-03-10T12:00:00Z')
    it('counts consecutive days including today', () => {
        const d = ['2026-03-10', '2026-03-09', '2026-03-08', '2026-03-05'].map((s) => new Date(`${s}T10:00:00Z`))
        expect(computeStreak(d, now)).toBe(3)
    })
    it('keeps the streak alive if today has no activity yet', () => {
        expect(computeStreak([new Date('2026-03-09T10:00:00Z')], now)).toBe(1)
    })
    it('is zero after a gap', () => {
        expect(computeStreak([new Date('2026-03-01T10:00:00Z')], now)).toBe(0)
    })
})

describe('utilities', () => {
    it('jwt round trip and tamper detection', () => {
        const token = jwtUtils.createToken({ userId: 'u1' }, 'secret', '1m')
        expect(jwtUtils.verifyToken(token, 'secret')).toMatchObject({ success: true })
        expect(jwtUtils.verifyToken(token, 'other').success).toBe(false)
        expect(jwtUtils.verifyToken(token + 'x', 'secret').success).toBe(false)
    })
    it('otp is 6 digits and hashing is deterministic', () => {
        expect(generateOtp()).toMatch(/^\d{6}$/)
        expect(sha256('a')).toBe(sha256('a'))
        expect(sha256('a')).not.toBe(sha256('b'))
    })
    it('pagination meta', () => {
        expect(buildMeta(2, 10, 25)).toEqual({ page: 2, limit: 10, total: 25, totalPages: 3 })
        expect(buildMeta(1, 10, 0).totalPages).toBe(1)
    })
    it('text normalisation and word count', () => {
        expect(normalizeText('a\u0000b\r\n\n\n\nc  \n')).toBe('ab\n\nc')
        expect(countWords('one two  three')).toBe(3)
    })
    it('search snippet centres on the match', () => {
        const s = makeSnippet('x'.repeat(200) + ' photosynthesis ' + 'y'.repeat(200), 'photosynthesis')
        expect(s).toContain('photosynthesis')
        expect(s.startsWith('…')).toBe(true)
    })
})
