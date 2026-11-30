import crypto from 'crypto'

export const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex')

export const randomToken = (bytes = 48) => crypto.randomBytes(bytes).toString('hex')

export const generateOtp = () => crypto.randomInt(0, 1_000_000).toString().padStart(6, '0')
