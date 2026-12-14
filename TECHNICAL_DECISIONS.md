# TECHNICAL_DECISIONS.md

## 1. Vite + React 19 + Express (`server.ts`) Architecture
- **Decision**: Retain the repository's existing Vite 8 + React 19 + Express stack (`server.ts` via `tsx`) rather than rewriting to Next.js.
- **Reason**: Matches the container runtime (`port 3000`, `vite.middlewares` in dev, `dist/` static serving in production) with zero framework churn.

## 2. Dual-Mode Persistence & 19-Table Supabase Repository (`storage.ts`, `syncMapper.ts`, `supabaseRepository.ts`)
- **Decision**: Retain persistent `localStorage` (`idris_os_state_v1` + `idris_os_local_pre_sync_backup_v1`) as an offline-first cache alongside an optional `@supabase/supabase-js` repository adapter covering all 19 RLS-protected PostgreSQL tables in topological dependency waves.
- **Reason**: Deterministic user-scoped UUID mapping prevents cross-user primary key collisions and duplicate sync inserts; pre-sync snapshots and explicit migration dialogs eliminate silent data loss; and keeping local mode operational ensures daily usability even offline or before Supabase API secrets are finalized.

## 3. Server-Side AI Proxy (`/api/ai/coach` & `serverSecurity.ts`)
- **Decision**: Route all AI requests through Express `/api/ai/coach` using `@google/genai` (`GEMINI_API_KEY` in `process.env`) or an origin-isolated OpenAI-compatible server endpoint, protected by sliding-window rate limiting, bounded transient backoff retry, HTTPS-only custom endpoint enforcement, DNS resolution inspection, CIDR blocks across IPv4/IPv6, and `redirect: 'error'`.
- **Reason**: Keeps secrets strictly on the server, prevents credential leakage to untrusted user-supplied endpoints, and blocks SSRF bypass vectors.

## 4. Pure Functional Analytics & Relational Cleanup Engine (`src/utils/analytics.ts`)
- **Decision**: Isolate Project Health, Habit Streaks, Growth Analytics, Search, Course-to-Skill guardrails, strict `ImportStateSchema`, `isSafeHttpUrl`, and cascading delete cleanup (`deleteProjectWithCleanup`, `deleteHabitWithCleanup`, `deleteTaskWithCleanup`) in pure functions tested with `node:test`.
- **Reason**: Guarantees zero fabricated metrics, prevents dangling references on deletions, and ensures deterministic testing independent of React UI.

## 5. Swiss Minimalist Dual-Theme & RTL Styling
- **Decision**: Use Tailwind v4 `@custom-variant dark`, CSS design tokens, unboxed tabular metadata (`tabular-nums`), logical CSS spacing (`start-*`, `ps-*`, `ms-*`, `me-*`, `text-start`), and dynamic `dir="rtl"` + `Cairo` font switching for Arabic.
- **Reason**: Matches Linear/Notion/Swiss design references and ensures readable contrast and symmetrical RTL layout in both Light and Dark modes.
