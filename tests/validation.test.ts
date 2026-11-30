import { describe, expect, it } from 'vitest'
import { AuthValidation } from '../src/app/module/auth/auth.validation'
import { NoteValidation } from '../src/app/module/note/note.validation'
import { AiValidation } from '../src/app/module/ai/ai.validation'

describe('auth validation', () => {
    it('normalises email and accepts a strong password', () => {
        const r = AuthValidation.register.parse({ name: 'Abu', email: '  ABU@Example.COM ', password: 'Strong123' })
        expect(r.email).toBe('abu@example.com')
    })
    it.each(['short1A', 'alllowercase1', 'ALLUPPERCASE1', 'NoDigitsHere'])('rejects weak password %s', (password) => {
        expect(AuthValidation.register.safeParse({ name: 'Abu', email: 'a@b.co', password }).success).toBe(false)
    })
    it('rejects invalid email', () => {
        expect(AuthValidation.login.safeParse({ email: 'nope', password: 'x' }).success).toBe(false)
    })
    it('requires a 6 char otp for reset', () => {
        expect(AuthValidation.resetPassword.safeParse({ email: 'a@b.co', otp: '123', newPassword: 'Strong123' }).success).toBe(false)
    })
})

describe('note + ai validation', () => {
    it('applies list defaults', () => {
        const q = NoteValidation.list.parse({})
        expect(q).toMatchObject({ page: 1, limit: 10, sortBy: 'createdAt', sortOrder: 'desc' })
    })
    it('caps page size', () => {
        expect(NoteValidation.list.safeParse({ limit: '500' }).success).toBe(false)
    })
    it('chat rejects both noteId and subjectId', () => {
        const id = '0198a1f0-7b3a-7c00-8000-000000000001'
        expect(AiValidation.chat.safeParse({ message: 'hello', noteId: id, subjectId: id }).success).toBe(false)
    })
    it('quiz defaults', () => {
        expect(AiValidation.quiz.parse({})).toEqual({ count: 8, difficulty: 'MEDIUM' })
    })
})
