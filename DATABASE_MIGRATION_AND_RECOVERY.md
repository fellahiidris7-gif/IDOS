# IDRIS OS — Database Migration & Recovery Guide

## 1. Architecture Overview
IDRIS OS supports a dual-mode persistence layer through `src/services/storage.ts`, `src/services/supabaseClient.ts`, `src/services/syncMapper.ts`, and `src/services/supabaseRepository.ts`:
- **Local Workspace Cache (`localStorage`)**: Active by default in Local Mode (`idris_os_state_v1`) and continuously retained as an offline cache when Supabase Auth is connected.
- **Supabase PostgreSQL Backend (19 Tables)**: Normalized relational storage with tenant-scoped composite foreign keys, JSONB cross-tenant integrity triggers, explicit least-privilege role grants, owner-scoped Row Level Security (`to authenticated` with `(select auth.uid())`), automatic Auth signup profile provisioning, automated `updated_at` triggers, and 36 performance/FK indexes (`supabase/migrations/001_initial_schema.sql`).

## 2. Hardened Database Guarantees (`001_initial_schema.sql`)
1. **Multi-Tenant Composite Foreign Keys (13 FKs + 5 Parent Composite Keys)**:
   - Parent tables (`projects`, `habits`, `learning_paths`, `skills`, `tasks`) expose `unique (id, user_id)` constraints.
   - Required child relations (`project_milestones.project_id`, `habit_logs.habit_id`) enforce `(col, user_id) -> parent(id, user_id) ON DELETE CASCADE`.
   - Optional child relations (`ideas.promoted_to_project_id`, `tasks.project_id`, `tasks.learning_path_id`, `learning_sessions.learning_path_id`, `learning_sessions.skill_id`, `notes.linked_project_id`, `notes.linked_learning_path_id`, `notes.linked_skill_id`, `resources.linked_project_id`, `focus_sessions.task_id`, `focus_sessions.project_id`) enforce `(col, user_id) -> parent(id, user_id) ON DELETE SET NULL (col)` (PostgreSQL 15+ column-targeted nullification, preserving `user_id NOT NULL`).
   - An idempotent `DO $$` upgrade block replaces any legacy 1-column FKs from earlier installs without dropping tables or deleting user data.
2. **JSONB Tenant Reference Validation & Cleanup**:
   - `validate_jsonb_tenant_references()` validates on `BEFORE INSERT OR UPDATE` that every UUID stored in `skills.associated_project_ids`, `courses.linked_skill_ids`, `resources.linked_skill_ids`, `learning_paths.prerequisite_skill_ids`, and `learning_paths.stages[].modules[].linkedProjectId` belongs to `new.user_id`.
   - `cleanup_deleted_project_jsonb_refs()` and `cleanup_deleted_skill_jsonb_refs()` scrub deleted project/skill UUIDs from those JSONB fields on `AFTER DELETE`.
3. **Explicit Role Privileges & RLS**:
   - `PUBLIC` and `anon` have all privileges revoked across all 19 tables and trigger functions (`anon` cannot read or write private workspace data).
   - `authenticated` receives strictly DML (`SELECT, INSERT, UPDATE, DELETE`) governed by owner-scoped `to authenticated` RLS policies (`(select auth.uid()) = user_id` / `id`).
   - `service_role` retains administrative privileges (`ALL PRIVILEGES` + `EXECUTE`).
4. **Safe Auth Signup Profile Provisioning**:
   - `on_auth_user_created` (`AFTER INSERT ON auth.users`) invokes `public.handle_new_user()` (`SECURITY DEFINER`, `set search_path = ''`) using `ON CONFLICT (id) DO NOTHING` to avoid duplicate profiles and an `EXCEPTION WHEN OTHERS` fallback (`RAISE WARNING`) so unexpected errors never block user signup.
   - An idempotent backfill inserts missing skeleton profiles for any pre-existing `auth.users` rows.

## 3. Initial Database Provisioning (Fresh or Existing Project)
1. Create or open a Supabase project (PostgreSQL 15+).
2. Open **SQL Editor** and execute the entire contents of `supabase/migrations/001_initial_schema.sql` (safe on a fresh project and idempotent on existing projects).
3. Verify that all **19 tables** exist under `public` with RLS enabled and `on_auth_user_created` attached to `auth.users`:
   `profiles`, `user_settings`, `projects`, `project_milestones`, `ideas`, `goals`, `habits`, `habit_logs`, `learning_paths`, `tasks`, `skills`, `courses`, `learning_sessions`, `notes`, `resources`, `focus_sessions`, `daily_reviews`, `weekly_reviews`, `ai_conversations`.
4. Configure **Authentication -> Providers -> Email** (and Redirect URL matching your `APP_URL` / `http://localhost:3000`).
5. Set environment variables (never expose `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` client variables; `VITE_SUPABASE_URL` must be the Project API URL `https://<project-ref>.supabase.co`):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_URL` (mirrors `VITE_SUPABASE_URL` for `server.ts` JWT verification)
   - `SUPABASE_ANON_KEY` (mirrors `VITE_SUPABASE_ANON_KEY` for `server.ts` JWT verification)
   - `REQUIRE_SUPABASE_AUTH=true` (recommended for multi-user production hosting to enforce fail-closed JWT checks on `POST /api/ai/coach`)

## 4. Repository Adapter Synchronization & Duplicate Prevention
- **Deterministic UUID Normalization**: `normalizeStateIdsToUuids(state, userId)` maps legacy string IDs deterministically to RFC-4122 UUIDs scoped by `${userId}::${table}::${legacyId}` and strips dangling references before serialization.
- **5-Wave Topological Sync (`src/services/supabaseRepository.ts`)**:
  - `UPSERT_WAVES` orders independent roots (`projects`, `habits`, `goals`, `profiles`, `user_settings`) -> `skills` + project/habit children -> `learning_paths`, `courses`, `resources` -> `tasks`, `learning_sessions`, `notes` -> `focus_sessions`, satisfying both composite FKs and JSONB reference validation triggers without race conditions.
  - `DELETE_WAVES` executes in the exact reverse dependency order.
- **Signup Profile Awareness**: `hasExistingCloudWorkspaceData()` ignores an untouched auto-created skeleton `profiles` row so brand-new users migrating local data are not shown false cloud conflicts, and `mergeLocalAndRemoteWorkspaces()` preserves populated local profile fields over empty signup skeletons.
- **Natural-Key Deduplication**: `habit_logs (habit_id, log_date)`, `daily_reviews (user_id, review_date)`, and `weekly_reviews (user_id, week_start)` are deduplicated client-side and enforced via `onConflict` clauses.

## 5. Safe Local-to-Cloud Migration & Recovery Procedures
- **Automatic Pre-Sync Backup**: Stored in `localStorage` (`idris_os_local_pre_sync_backup_v1`) before migrating or replacing workspace state, restorable anytime from **Settings -> Data Persistence, Cloud Sync & Portability -> Restore Pre-Sync Local Backup**.
- **Offline Edits**: Saved immediately to `localStorage` with `idris_os_pending_sync_v1_<userId>`, surfaced via an Offline banner, and flushed automatically on `online` reconnect.
- **Full JSON Export / Import**: Available anytime in **Settings**, validated strictly against `ImportStateSchema` (`src/utils/analytics.ts`).
