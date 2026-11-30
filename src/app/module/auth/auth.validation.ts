import { z } from 'zod'

const password = z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters')
    .regex(/[a-z]/, 'Password needs a lowercase letter')
    .regex(/[A-Z]/, 'Password needs an uppercase letter')
    .regex(/\d/, 'Password needs a number')

const email = z.string().trim().toLowerCase().pipe(z.email('Invalid email address'))

export const AuthValidation = {
    register: z.object({ name: z.string().trim().min(2).max(80), email, password }),
    login: z.object({ email, password: z.string().min(1) }),
    forgotPassword: z.object({ email }),
    resetPassword: z.object({ email, otp: z.string().length(6), newPassword: password }),
    changePassword: z.object({ currentPassword: z.string().min(1), newPassword: password }),
    verifyEmail: z.object({ otp: z.string().length(6) }),
}
