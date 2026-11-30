import { CookieOptions, Response } from 'express'
import config from '../config'

const base = (maxAge: number): CookieOptions => ({
    httpOnly: true,
    // Cross-site (Vercel frontend -> separate API domain) requires SameSite=None + Secure.
    secure: config.is_production,
    sameSite: config.is_production ? 'none' : 'lax',
    maxAge,
    path: '/',
})

export const ACCESS_COOKIE_MS = 15 * 60 * 1000
export const REFRESH_COOKIE_MS = 7 * 24 * 60 * 60 * 1000

export const setAuthCookies = (res: Response, accessToken: string, refreshToken: string) => {
    res.cookie('accessToken', accessToken, base(ACCESS_COOKIE_MS))
    res.cookie('refreshToken', refreshToken, base(REFRESH_COOKIE_MS))
}

export const clearAuthCookies = (res: Response) => {
    const opts = base(0)
    delete opts.maxAge
    res.clearCookie('accessToken', opts)
    res.clearCookie('refreshToken', opts)
}
