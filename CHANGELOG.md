# CHANGELOG.md

## Session 1 — Initial Full-Stack Build (2026-12-07)
- Audited initial repository and installed `@google/genai@latest` and `zod`.
- Configured Tailwind v4 custom dark mode, Swiss minimalist palette, and English/Arabic (`Cairo`) typography.
- Built Express server (`server.ts`) with `/api/health` and `/api/ai/coach` supporting Gemini and OpenAI-compatible endpoints.
- Implemented domain models, grounded seed data for Idris, local storage persistence, JSON backup export/import, and Supabase migration SQL.
- Built all 5 core modules (Life System, Learning Lab, Project Studio, Second Brain, Growth Analytics), Command Center Dashboard, IDRIS AI Coach, Global Search, Quick Capture, and Settings.
- Added unit tests (`src/utils/analytics.test.ts`) and verified the running application in headless Chromium.

## Session 2 — Technical Audit, Security Hardening & CRUD Completeness (2026-12-07)
- Added `serverSecurity.ts` and `serverSecurity.test.ts`: isolated `OPENAI_COMPATIBLE_API_KEY` from untrusted `customEndpoint` URLs, enforced HTTPS on custom endpoints, added full IPv4/IPv6 CIDR and DNS lookup SSRF blocking, and enabled `redirect: 'error'` on `fetch()`.
- Hardened `/api/ai/coach` with sliding-window rate limiting, transient `503`/`429` exponential backoff retry for Gemini, `504` timeout handling, and clean error normalization.
- Upgraded `ImportStateSchema` (`src/utils/analytics.ts`) from `z.array(z.any())` to strict entity-level Zod validation, added `isSafeHttpUrl`, and added cascading delete cleanup helpers (`deleteProjectWithCleanup`, `deleteHabitWithCleanup`, `deleteTaskWithCleanup`).
- Expanded Supabase migration (`supabase/migrations/001_initial_schema.sql`) with `public.ideas`, 24 indexes, `updated_at` triggers, and explicit `USING` + `WITH CHECK` RLS policies across all 19 tables.
- Fixed Focus Timer auto-logging & impure state updater (`src/hooks/useAppState.ts`), synced Daily/Weekly Review forms on state import/reset, and added missing edit/archive/delete CRUD controls across Life System, Learning Lab, Project Studio, and Second Brain.
- Published `AUDIT_REPORT.md`, `BUGS_AND_FIXES.md`, `PRODUCTION_READINESS.md`, and `walkthrough.md`.

## Session 3 — Supabase Auth, 19-Table Repository Sync & AI Route Protection (2026-12-07)
- Installed `@supabase/supabase-js` and implemented `src/services/supabaseClient.ts` with Project API URL validation (detecting common Supabase Dashboard URL misconfiguration cleanly).
- Built `src/services/syncMapper.ts` and `src/services/supabaseRepository.ts` implementing deterministic user-scoped UUID normalization, composite natural-key deduplication, full 19-table serialization/deserialization, and topological dependency wave upserts/deletes.
- Refactored `src/services/storage.ts` and `src/hooks/useAppState.ts` into a dual-mode repository adapter with offline change tracking, automatic reconnect flushing, and pre-sync local backup preservation (`idris_os_local_pre_sync_backup_v1`).
- Added `src/components/AuthSyncModal.tsx` (Sign In, Create Account, Magic Link, Sign Out, Migration reconciliation dialog) and integrated live sync status controls into `WorkspaceShell.tsx` and `SettingsView.tsx`.
- Protected `POST /api/ai/coach` with server-side Supabase JWT verification (`verifySupabaseAccessToken` in `serverSecurity.ts` and `server.ts`) and Bearer token forwarding in `AICoachView.tsx`.
- Added `DATABASE_MIGRATION_AND_RECOVERY.md` and `src/services/syncMapper.test.ts` (`20/20` unit & integration tests passing).

## Session 4 — Supabase Multi-Tenant Hardening, Privileges & Profile Provisioning (2026-12-08)
- Hardened `supabase/migrations/001_initial_schema.sql` across all 19 tables with composite `(id, user_id)` parent keys, 13 composite tenant-scoped foreign keys (including PostgreSQL 15+ column-targeted `ON DELETE SET NULL (col)`), and an idempotent `DO $$` upgrade path for pre-existing installations.
- Added `validate_jsonb_tenant_references()` and `AFTER DELETE` JSONB cleanup triggers protecting `skills.associated_project_ids`, `courses.linked_skill_ids`, `resources.linked_skill_ids`, `learning_paths.prerequisite_skill_ids`, and `learning_paths.stages[].modules[].linkedProjectId` against cross-tenant references.
- Explicitly revoked all table and trigger function privileges from `PUBLIC` and `anon`, granted strictly `SELECT, INSERT, UPDATE, DELETE` to `authenticated`, preserved `service_role` admin privileges, and tightened RLS policies with `to authenticated` and `(select auth.uid())`.
- Added idempotent Auth signup profile provisioning (`public.handle_new_user()` + `on_auth_user_created` trigger on `auth.users` with `SECURITY DEFINER`, `set search_path = ''`, `ON CONFLICT (id) DO NOTHING`, and `EXCEPTION WHEN OTHERS` fallback) plus pre-existing user backfill.
- Updated `src/services/supabaseRepository.ts` (`UPSERT_WAVES` / `DELETE_WAVES` 5-wave ordering and `hasExistingCloudWorkspaceData`) and `src/services/syncMapper.ts` (skeleton signup profile merge preservation), plus unit tests in `src/services/syncMapper.test.ts`.

