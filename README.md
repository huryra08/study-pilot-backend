# StudyPilot — Backend

AI study app API: upload notes, extract text, then generate summaries, flashcards and quizzes, chat with your notes (RAG), and get a revision plan.

**Stack:** Node.js · Express 5 · TypeScript · Prisma 7 · PostgreSQL · Zod · JWT · Google Gemini · Vitest

Built on the PH Healthcare starter layout: `src/app/{config,lib,middleware,module,utils}` with `controller / service / route / validation` per module.

## Quick start

```bash
npm install                 # also runs prisma generate
cp .env.example .env        # set DATABASE_URL, JWT secrets, GEMINI_API_KEY
npx prisma migrate dev --name init   # creates prisma/migrations
npm run seed                # creates the SUPER_ADMIN from SEED_ADMIN_* env vars
npm run dev                 # http://localhost:5000
npm test
```

Production (non-Vercel): `npm run db:deploy && npm start`.

## Deployment (Vercel)

The backend is deployed on Vercel from this GitHub repo, branch `main`. Every push to `main` redeploys automatically. No CLI is needed.

**Live address:** https://study-pilot-backend.vercel.app

### How to check that it works

- Health check: open `/health`, for example https://study-pilot-backend.vercel.app/health. A working server returns `success: true`, `status: ok` and an uptime number.
- Welcome page: the root address returns `Welcome to StudyPilot API`.
- All API routes start with `/api/v1`.
- Spell the address exactly: `study-pilot-backend`. A wrong spelling shows `404 DEPLOYMENT_NOT_FOUND`.

### If you see 500 FUNCTION_INVOCATION_FAILED

1. In Vercel open the project, then Logs, then Runtime Logs. Click the newest line and read the full message.
2. Check that every environment variable exists under Settings, Environment Variables: `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, SMTP settings, `FRONTEND_URL`, and `NODE_ENV=production`.
3. After changing an environment variable, redeploy it: Deployments, the three dots on the latest one, Redeploy.
4. The preview picture on the Vercel Overview page can show an old error. Ignore it and trust the health check.

### How the Vercel build works (do not change without reading)

- `vercel.json` sends every request to `api/index.ts`.
- `api/index.ts` only re-exports the bundled file `api/handler.js`.
- The build command is `tsup && tsup --config tsup.vercel.config.ts`. The first part builds `dist/server.js` for a local `npm start`. The second part bundles the whole Express app into `api/handler.js`.
- The bundle step fixes the Node error `ERR_UNSUPPORTED_DIR_IMPORT`, which happens when Vercel runs the raw source files.
- Do not delete `tsup.vercel.config.ts` and do not point `vercel.json` back at `src/app.ts`.
- `src/server.ts` is only for running a persistent local server.
- Keep secrets in Vercel's environment settings. Never commit `.env`. Keep `package-lock.json` committed.
- If `npm run build` is blocked on Windows by an Application Control policy, skip the local build. Vercel builds on its own servers.

## Coverage of the requirements

| Requirement | Where |
| --- | --- |
| Auth, subjects, notes upload, text extraction, summaries, flashcards, quiz generator, quiz scoring, progress dashboard, revision planner, search/filters, admin dashboard | `src/app/module/*` |
| 5 AI features | summary, flashcards, quiz, chat with notes, revision plan (`module/ai`, `module/revision`) |
| Advanced AI | RAG chat with embeddings + cosine ranking (`ai.service.ts#chat`); structured JSON quiz/summary/flashcards/plan validated with Zod (`ai/schemas.ts`) |
| Security (backend-enforced) | helmet headers, rate limiting (global/auth/AI), httpOnly + Secure + SameSite cookies, refresh-token rotation with reuse detection, password reset via OTP, email verification, account lockout, Zod validation, RBAC re-checked against the DB on every request |
| Admin | user list/block/role/AI-limit/delete, content moderation, stats, AI cost monitor, activity log (`/api/v1/admin`) |
| AI cost control | per-user daily quota, usage + token + cost logging per call, lazy embeddings, input clipping |

## API (`/api/v1`, JSON, cookies or `Authorization: Bearer`)

Responses: `{ success, statusCode, message, data, meta? }`. Errors add `details` for validation.

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/register` `login` `logout` `refresh-token` · `GET /auth/me` · `POST /auth/forgot-password` `reset-password` `change-password` `verify-email` `resend-verification` |
| Profile | `PATCH /users/me` · `DELETE /users/me` |
| Subjects | `POST/GET /subjects` · `GET/PATCH/DELETE /subjects/:id` (search, sortBy, page, limit) |
| Notes | `POST /notes` (multipart: `file` PDF/DOCX/TXT/MD **or** `text`, plus `title`, `subjectId`) · `GET /notes?subjectId&search&pinned&sourceType&sortBy` · `GET/PATCH/DELETE /notes/:id` |
| AI | `POST /ai/notes/:noteId/summary` `flashcards` `quiz` · `GET /ai/notes/:noteId/summaries` · `POST /ai/chat` · `GET /ai/chat/sessions[/:id]` · `DELETE /ai/chat/sessions/:id` |
| Flashcards | `POST/GET /flashcards?due=true` · `PATCH/DELETE /flashcards/:id` · `POST /flashcards/:id/review {correct}` (Leitner boxes) |
| Quizzes | `GET /quizzes` · `GET /quizzes/:id` (answers hidden) · `POST /quizzes/:id/attempts` (scored server-side) · `GET /quizzes/:id/attempts` · `GET /quizzes/attempts/:id` |
| Revision | `POST /revision-plans {subjectId, examDate, hoursPerDay}` · `GET /revision-plans[/:id]` · `PATCH /revision-plans/tasks/:id {status}` |
| Progress | `GET /progress/overview` · `GET /progress/today` |
| Search | `GET /search?q=` (subjects, notes with snippets, flashcards, quizzes) |
| Admin (ADMIN/SUPER_ADMIN) | `GET /admin/stats` `ai-usage` `activity` `users` `notes` · `PATCH /admin/users/:id/status` `ai-limit` · `PATCH /admin/users/:id/role` (super admin only) · `DELETE /admin/users/:id` `notes/:id` |

## AI architecture

```
Client → Express (auth, validate, AI rate limit) → ai.service
   ├─ daily quota check → Gemini (backend only, key in env) → Zod-validate output (1 auto-retry) → persist
   └─ RAG: note → chunk (≈1200 chars) → embed (lazy, first chat) → note_chunks.embedding (Float[])
           question → embed → cosine top-5 → grounded prompt with [n] citations → answer + sources
Every call → ai_usage_logs (tokens, est. cost, latency, success)
```

- Notes are wrapped in `<notes>` tags and declared untrusted to reduce prompt injection.
- Failures map to clean HTTP errors: 503 (no key), 429 (provider/quota), 504 (timeout), 502 (bad output).
- Transient Gemini errors (500, 502, 503, 504) are retried with a short wait, then the fallback model (`GEMINI_FALLBACK_MODEL`) is tried once. A 429 is never retried, so the daily quota is not wasted.
- Embeddings are sent in small paced batches to stay under the free tier limit of about 30,000 embedding tokens per minute. The first chat message on a big note can take a couple of minutes.
- Embeddings are stored as `Float[]` and ranked in Node, fine for personal-scale data. For larger scale, move to a pgvector column.

## ERD

```mermaid
erDiagram
  User ||--o{ Subject : owns
  User ||--o{ RefreshToken : has
  User ||--o{ Otp : has
  User ||--o{ AiUsageLog : generates
  Subject ||--o{ Note : contains
  Subject ||--o{ Flashcard : has
  Subject ||--o{ Quiz : has
  Subject ||--o{ RevisionPlan : has
  Note ||--o{ NoteChunk : "embedded as"
  Note ||--o{ Summary : has
  Note ||--o{ Flashcard : yields
  Note ||--o{ Quiz : yields
  Quiz ||--o{ QuizQuestion : has
  Quiz ||--o{ QuizAttempt : "attempted in"
  User ||--o{ QuizAttempt : takes
  User ||--o{ ChatSession : starts
  ChatSession ||--o{ ChatMessage : has
  RevisionPlan ||--o{ RevisionTask : has
```

## Notes and limits

- Original uploaded files are not stored; only extracted text and metadata. Add S3/Cloudinary if you need downloads.
- Scanned/image-only PDFs are rejected (no OCR).
- Without SMTP settings, OTP emails are printed to the console in development only.
- The free Gemini key allows only about 20 requests per day per model and a low tokens-per-minute limit. A 429 means a quota is used up; a 503 means Google is busy.
- The starter's `.env.example` contained real-looking secrets; this one uses placeholders. Rotate any secrets you reused.