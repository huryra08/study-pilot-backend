import { z } from 'zod'

// Validation of AI *outputs*. Anything the model returns must pass these before use.
export const summaryOutputSchema = z.object({
    summary: z.string().min(20),
    keyPoints: z.array(z.string().min(3)).min(1).max(12),
})

export const flashcardsOutputSchema = z.object({
    flashcards: z
        .array(z.object({ front: z.string().min(3).max(500), back: z.string().min(1).max(1000) }))
        .min(1)
        .max(40),
})

export const quizOutputSchema = z.object({
    title: z.string().min(3).max(150),
    questions: z
        .array(
            z
                .object({
                    type: z.enum(['MCQ', 'TRUE_FALSE']).default('MCQ'),
                    question: z.string().min(5),
                    options: z.array(z.string().min(1)).min(2).max(6),
                    correctIndex: z.number().int().min(0),
                    explanation: z.string().optional(),
                })
                .refine((q) => q.correctIndex < q.options.length, { message: 'correctIndex out of range' }),
        )
        .min(1)
        .max(30),
})

export const revisionOutputSchema = z.object({
    tasks: z
        .array(
            z.object({
                date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
                topic: z.string().min(2),
                activity: z.string().min(2),
                minutes: z.number().int().min(5).max(480),
            }),
        )
        .min(1)
        .max(120),
})
