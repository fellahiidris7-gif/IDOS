# IDRIS OS

**Build Yourself. Build Your Future.**  
*Less Planning. More Building.*

IDRIS OS is a full-stack personal operating system unifying daily execution, AI engineering learning, project management, second-brain knowledge, growth analytics, and an integrated AI personal coach.

## Stack
- React 19, TypeScript, Vite 8, Tailwind CSS v4
- Express (`server.ts`) with `@google/genai` and Zod validation
- Persistent Local Development Mode (`localStorage`) + Supabase PostgreSQL migration ready (`supabase/migrations/001_initial_schema.sql`)

## Environment Variables
Copy `.env.example` to `.env` (or configure secrets in your hosting environment):
- `GEMINI_API_KEY` — Server-side Gemini API key for IDRIS AI Coach.
- `APP_URL` — Public application URL.
- `OPENAI_COMPATIBLE_BASE_URL` / `OPENAI_COMPATIBLE_API_KEY` — Optional OpenAI-compatible provider credentials (server-side only).
- `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` — Optional Supabase project keys for production PostgreSQL sync.

## Scripts
- `npm run dev` — Start Express + Vite dev server on port 3000.
- `npm run build` — Build frontend bundle into `dist/`.
- `npm run start` — Serve production build via Express on port 3000.
- `npm run lint` — TypeScript typecheck (`tsc --noEmit`).
- `npx --yes tsx --test src/utils/analytics.test.ts` — Run core logic unit tests.
