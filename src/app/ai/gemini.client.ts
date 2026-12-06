import { z, ZodType } from 'zod'
import config from '../config'
import { AppError } from '../errors/AppError'

const BASE = 'https://generativelanguage.googleapis.com/v1beta'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Provider statuses that are usually temporary.
const isTransient = (status: number) => status === 500 || status === 502 || status === 503 || status === 504

export type AiUsage = { promptTokens: number; completionTokens: number }
export type AiResult<T> = { data: T; usage: AiUsage }

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number }
  error?: { message?: string }
}

const post = async <T>(path: string, body: unknown): Promise<T> => {
  if (!config.ai.api_key) throw new AppError(503, 'AI features are not configured on the server.')

  const attempt = async (): Promise<Response> => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), config.ai.timeout_ms)
    try {
      return await fetch(`${BASE}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.ai.api_key },
        body: JSON.stringify(body),
        signal: controller.signal,
      })
    } catch (error) {
      if ((error as Error).name === 'AbortError') throw new AppError(504, 'The AI provider timed out. Please try again.')
      throw new AppError(502, 'Could not reach the AI provider.')
    } finally {
      clearTimeout(timer)
    }
  }

  // Up to 3 tries total. Waits 2s, then 4s when Gemini says it is busy.
  // A 429 (rate limit) is NOT retried here, so the daily quota is not wasted.
  let res = await attempt()
  for (let retry = 1; retry <= 2 && isTransient(res.status); retry++) {
    await sleep(2000 * 2 ** (retry - 1))
    res = await attempt()
  }

  if (res.status === 429) throw new AppError(429, 'The AI provider is rate limiting requests. Try again shortly.')
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new AppError(502, 'The AI provider returned an error.', config.is_production ? undefined : text.slice(0, 300))
  }
  return (await res.json()) as T
}

export type ChatTurn = { role: 'user' | 'model'; text: string }

const generateRaw = async (system: string, turns: ChatTurn[], json: boolean, temperature: number) => {
  const payload = {
    systemInstruction: { parts: [{ text: system }] },
    contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    generationConfig: {
      temperature,
      ...(json ? { responseMimeType: 'application/json' } : {}),
    },
  }

  let response: GeminiResponse
  try {
    response = await post<GeminiResponse>(`models/${config.ai.model}:generateContent`, payload)
  } catch (error) {
    // Main model is busy or failing: try the fallback model once.
    const busy = error instanceof AppError && (error.statusCode === 502 || error.statusCode === 504)
    const fallback = config.ai.fallback_model
    if (!busy || !fallback || fallback === config.ai.model) throw error
    response = await post<GeminiResponse>(`models/${fallback}:generateContent`, payload)
  }

  const candidate = response.candidates?.[0]
  const text = candidate?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
  if (!text.trim()) {
    throw new AppError(502, candidate?.finishReason === 'SAFETY' ? 'The AI blocked this content.' : 'The AI returned an empty response.')
  }
  const usage: AiUsage = {
    promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
    completionTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
  }
  return { text, usage }
}

export const generateText = async (system: string, turns: ChatTurn[], temperature = 0.4): Promise<AiResult<string>> => {
  const { text, usage } = await generateRaw(system, turns, false, temperature)
  return { data: text.trim(), usage }
}

/** Strips ```json fences some models add even in JSON mode. */
export const parseJsonLoose = (raw: string): unknown => {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim()
  return JSON.parse(cleaned)
}

/**
 * Structured output: JSON mode + strict Zod validation of the model's answer.
 * If the output is malformed, retry once with the validation error fed back.
 */
export const generateStructured = async <S extends ZodType>(
  system: string,
  userPrompt: string,
  schema: S,
  temperature = 0.3,
): Promise<AiResult<z.infer<S>>> => {
  const total: AiUsage = { promptTokens: 0, completionTokens: 0 }
  let prompt = userPrompt
  let lastError = ''
  for (let i = 0; i < 2; i++) {
    const { text, usage } = await generateRaw(system, [{ role: 'user', text: prompt }], true, temperature)
    total.promptTokens += usage.promptTokens
    total.completionTokens += usage.completionTokens
    try {
      const parsed = schema.parse(parseJsonLoose(text))
      return { data: parsed, usage: total }
    } catch (error) {
      lastError = error instanceof Error ? error.message.slice(0, 400) : 'invalid JSON'
      prompt = `${userPrompt}\n\nYour previous reply was invalid (${lastError}). Reply again with ONLY valid JSON that matches the required schema.`
    }
  }
  throw new AppError(502, 'The AI returned an invalid structured response. Please try again.')
}

// Free tier allows about 30,000 embedding tokens per minute. We estimate ~4 chars per token
// and keep each minute under a safe budget, pausing between batches when needed.
const EMBED_BATCH_SIZE = 5
const EMBED_TOKENS_PER_MINUTE = 12000

export const embedTexts = async (texts: string[], taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY') => {
  const out: number[][] = []
  let chars = 0
  let windowStart = Date.now()
  let windowTokens = 0

  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBED_BATCH_SIZE)
    const batchTokens = Math.ceil(batch.reduce((n, t) => n + t.length, 0) / 4)

    // If this batch would push us over the per-minute budget, wait for the next minute window.
    if (windowTokens > 0 && windowTokens + batchTokens > EMBED_TOKENS_PER_MINUTE) {
      const wait = 60_000 - (Date.now() - windowStart)
      if (wait > 0) await sleep(wait + 500)
      windowStart = Date.now()
      windowTokens = 0
    }
    if (Date.now() - windowStart >= 60_000) {
      windowStart = Date.now()
      windowTokens = 0
    }

    const response = await post<{ embeddings?: { values: number[] }[] }>(
      `models/${config.ai.embedding_model}:batchEmbedContents`,
      {
        requests: batch.map((text) => ({
          model: `models/${config.ai.embedding_model}`,
          content: { parts: [{ text }] },
          taskType,
          outputDimensionality: 768,
        })),
      },
    )
    if (!response.embeddings || response.embeddings.length !== batch.length) {
      throw new AppError(502, 'The AI provider returned an invalid embedding response.')
    }
    out.push(...response.embeddings.map((e) => e.values))
    chars += batch.reduce((n, t) => n + t.length, 0)
    windowTokens += batchTokens
  }
  // Embedding API reports no token counts; estimate (~4 chars/token) for cost monitoring.
  return { data: out, usage: { promptTokens: Math.ceil(chars / 4), completionTokens: 0 } as AiUsage }
}