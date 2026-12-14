# IDRIS OS — Production Readiness Assessment

**Assessment Date**: 2026-12-07  
**Verdict**: **Safe for personal daily use in Local Mode, with full Supabase Auth, 19-table repository sync, and `/api/ai/coach` JWT protection implemented in code. Live multi-device cloud synchronization is awaiting a valid Project API URL (`https://<project-ref>.supabase.co`) in `VITE_SUPABASE_URL` and verification that `supabase/migrations/001_initial_schema.sql` has been executed on the target project.**

---

## 1. Readiness Scorecard

| Dimension | Status | Summary |
|---|---|---|
| Core Productivity & Planning Workflows | **Ready** | All 5 interconnected modules + Command Center Dashboard pass full CRUD, edit, archive, delete cleanup, and reload persistence. |
| AI Coach Security & Grounding | **Ready** | API keys stay strictly server-side (`process.env`); `dist/` bundle is clean; SSRF, key-exfiltration, rate-limiting, retry backoff, Zod validation, and Supabase JWT verification (`verifySupabaseAccessToken`) are implemented and tested. |
| Supabase Client, Auth & 19-Table Repository | **Code & Schema Hardened / Blocked on Env URL** | `@supabase/supabase-js`, Auth modal, deterministic user-scoped UUID mapper, 5-wave topological 19-table diff sync, offline queue, migration recovery, composite `(col, user_id)` FKs, JSONB tenant-ownership triggers, least-privilege `anon`/`authenticated`/`service_role` grants, and idempotent `handle_new_user()` Auth signup profile provisioning are implemented and unit-tested (`syncMapper.test.ts`). Live two-browser cloud persistence could not run because `VITE_SUPABASE_URL` was set to a `supabase.com/dashboard/...` webpage URL instead of `https://<project-ref>.supabase.co`. |
| Client Data Safety & Portability | **Ready** | Strict entity-level JSON backup validation prevents corrupted imports; `localStorage` primary cache + pre-sync local recovery snapshot (`idris_os_local_pre_sync_backup_v1`) protect against data loss. |
| Responsive UI & Themes | **Ready** | Verified clean Light/Dark themes and Desktop (1440×900) / Mobile (390×844) layouts with zero console errors. |
| Full Bilingual Localization (Arabic) | **Partial** | `dir="rtl"` mirroring, `Cairo` font, navigation, and Dashboard are localized; inner secondary views still show English form labels. |

---

## 2. Required Environment Variables

Configure these in `.env` (for local development) or AI Studio **Secrets** / Cloud Run environment variables (never commit real secrets to git or `.env.example`):

| Variable | Scope | Required? | Purpose |
|---|---|---|---|
| `GEMINI_API_KEY` | Server-only (`server.ts`) | **Yes** (for default AI Coach) | Authenticates `@google/genai` SDK calls from `/api/ai/coach`. |
| `OPENAI_COMPATIBLE_BASE_URL` | Server-only (`server.ts`) | Optional | Default base URL for an OpenAI-compatible provider. |
| `OPENAI_COMPATIBLE_API_KEY` | Server-only (`server.ts`) | Optional | Bearer token attached **only** when requests target `OPENAI_COMPATIBLE_BASE_URL`'s exact origin. |
| `VITE_SUPABASE_URL` | Client (`import.meta.env`) | Required for Cloud Sync | Public Supabase **Project API URL** (`https://<project-ref>.supabase.co` — **NOT** the `supabase.com/dashboard/...` webpage URL). |
| `VITE_SUPABASE_ANON_KEY` | Client (`import.meta.env`) | Required for Cloud Sync | Public Supabase anon/publishable key (protected by RLS policies and explicit table grant revocations). |
| `SUPABASE_URL` | Server-only (`server.ts`) | Recommended for Prod | Mirrors `VITE_SUPABASE_URL` for Express JWT verification on `/api/ai/coach` (falls back to `VITE_SUPABASE_URL` if unset). |
| `SUPABASE_ANON_KEY` | Server-only (`server.ts`) | Recommended for Prod | Mirrors `VITE_SUPABASE_ANON_KEY` for Express JWT verification (falls back to `VITE_SUPABASE_ANON_KEY` if unset). |
| `REQUIRE_SUPABASE_AUTH` | Server-only (`server.ts`) | Optional (`true` in multi-user prod) | When `'true'`, `/api/ai/coach` fails closed (`503`) if Supabase Auth credentials are missing. |

> **Security Note**: Never place `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, or `OPENAI_COMPATIBLE_API_KEY` in any `VITE_*` variable or client source file.

---

## 3. Final Checklist to Complete Live Cross-Device Activation

1. **Fix `VITE_SUPABASE_URL` in Secrets**: Replace `https://supabase.com/dashboard/project/<ref>/...` with `https://<ref>.supabase.co` (from **Supabase Project Settings -> API -> Project URL**).
2. **Apply Hardened Database Schema**: Run `/supabase/migrations/001_initial_schema.sql` in the Supabase SQL Editor (idempotent across fresh and existing PostgreSQL 15+ Supabase projects; creates/upgrades all 19 tables, composite tenant-scoped FKs, JSONB tenant-reference triggers, 36 indexes, `updated_at` triggers, `handle_new_user()` Auth signup trigger, explicit role grants, and `to authenticated` RLS policies).
3. **Configure Redirect URL**: In **Supabase Auth -> URL Configuration**, add your `APP_URL` and `http://localhost:3000` to Redirect URLs.
4. **Restart & Verify Cross-Device Sync**: Restart the server, sign in on Browser A, migrate local data, create/edit/delete a task, then sign in on Browser B with the same account to verify real cross-device sync and authenticated `/api/ai/coach` replies.
