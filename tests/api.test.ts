import request from 'supertest'
import { describe, expect, it } from 'vitest'
import app from '../src/app'

// These tests exercise the HTTP layer without a database: security headers, validation
// and authorization are all enforced before any query would run.
describe('platform & security', () => {
    it('health check responds and sets security headers', async () => {
        const res = await request(app).get('/health')
        expect(res.status).toBe(200)
        expect(res.headers['x-content-type-options']).toBe('nosniff')
        expect(res.headers['x-powered-by']).toBeUndefined()
    })
    it('unknown routes return a JSON 404', async () => {
        const res = await request(app).get('/api/v1/nope')
        expect(res.status).toBe(404)
        expect(res.body.success).toBe(false)
    })
    it('rejects malformed JSON with 400', async () => {
        const res = await request(app).post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{bad')
        expect(res.status).toBe(400)
    })
})

describe('auth endpoints validation', () => {
    it('register returns field-level validation errors', async () => {
        const res = await request(app).post('/api/v1/auth/register').send({ name: 'A', email: 'bad', password: 'weak' })
        expect(res.status).toBe(400)
        expect(res.body.message).toBe('Validation failed')
        expect(res.body.details.map((d: { path: string }) => d.path)).toEqual(expect.arrayContaining(['name', 'email', 'password']))
    })
    it('login rejects missing fields', async () => {
        const res = await request(app).post('/api/v1/auth/login').send({})
        expect(res.status).toBe(400)
    })
    it('refresh without a cookie is 401', async () => {
        const res = await request(app).post('/api/v1/auth/refresh-token')
        expect(res.status).toBe(401)
    })
})

describe('authorization is enforced by the backend', () => {
    const protectedRoutes = [
        ['get', '/api/v1/auth/me'],
        ['get', '/api/v1/subjects'],
        ['post', '/api/v1/notes'],
        ['post', '/api/v1/ai/chat'],
        ['get', '/api/v1/progress/overview'],
        ['get', '/api/v1/admin/stats'],
        ['get', '/api/v1/admin/users'],
    ] as const
    it.each(protectedRoutes)('%s %s requires login', async (method, path) => {
        const res = await request(app)[method](path)
        expect(res.status).toBe(401)
    })
    it('rejects a forged token', async () => {
        const res = await request(app).get('/api/v1/admin/stats').set('Authorization', 'Bearer not.a.token')
        expect(res.status).toBe(401)
    })
})
