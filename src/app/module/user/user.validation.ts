import { z } from 'zod'

export const UserValidation = {
    updateProfile: z.object({ name: z.string().trim().min(2).max(80) }),
}
