# IDRIS OS — Bugs & Fixes Log

Every verified bug discovered during the 2026-12-07 technical audit is documented below with severity, affected files, root cause, implemented fix, and verification status.

---

## Critical & High-Priority Issues (All Fixed & Verified)

### 1. [CRITICAL] Server OpenAI-Compatible API Key Exposed to User-Supplied `customEndpoint`
- **Affected Files**: `/server.ts`, `/serverSecurity.ts`
- **What Was Happening**: `callOpenAICompatibleProvider` unconditionally attached `Authorization: Bearer ${process.env.OPENAI_COMPATIBLE_API_KEY}` whenever `OPENAI_COMPATIBLE_API_KEY` was set, even if the client passed an arbitrary `customEndpoint` URL.
- **Fix Applied**: Added `shouldAttachServerOpenAiKey(customEndpoint, configuredServerBaseUrl)` in `/serverSecurity.ts`. Server credentials are attached **only** when `customEndpoint` is empty or matches the exact origin of `OPENAI_COMPATIBLE_BASE_URL`.
- **Verification**: Unit tested (`serverSecurity.test.ts`) + code-traced in `server.ts`.

### 2. [HIGH] SSRF Validation Bypass via IPv6 Brackets, Numeric/Mapped IPs, DNS Rebinding, and Redirects
- **Affected Files**: `/server.ts`, `/serverSecurity.ts`
- **What Was Happening**:
  - `new URL('http://[::1]:3000').hostname` returns `"[::1]"` (with brackets), bypassing `host === '::1'`. Live probe returned `500 fetch failed` instead of `400`.
  - No DNS resolution check (`dns.promises.lookup`), no CGNAT/ULA/IPv4-mapped IPv6 CIDR checks, plaintext `http:` allowed for custom endpoints, and `fetch()` followed HTTP redirects.
- **Fix Applied**: Implemented `isPrivateOrReservedIp` and `validateExternalEndpointUrl` in `/serverSecurity.ts` (bracket stripping, IPv4 & IPv6 CIDR blocks, `::ffff:` unmapping, `https:` enforcement for custom endpoints, credential rejection, `dns.promises.lookup(..., { all: true })` validation, and `redirect: 'error'` in `fetch()`).
- **Verification**: 8 live `POST /api/ai/coach` SSRF probes (`[::1]`, `127.0.0.1`, `169.254.169.254`, `2130706433`, `::ffff:127.0.0.1`, plaintext `http://`, invalid DNS) all returned HTTP `400`; unit tests passed (`serverSecurity.test.ts`).

### 3. [HIGH] Unbounded Upstream Error Dumps, Missing Rate Limiting & Transient Gemini 503 Fragility
- **Affected Files**: `/server.ts`, `/src/views/AICoachView.tsx`
- **What Was Happening**: `/api/ai/coach` lacked request rate limiting, leaked raw JSON error text, failed immediately on transient Gemini `503` high-demand responses, and `AICoachView.tsx` threw `SyntaxError` if an error body was non-JSON.
- **Fix Applied**: Added per-IP sliding-window rate limiter (25 req/min -> `429`), bounded exponential backoff retry (`450ms` / `1100ms`, max 3 attempts) on transient `503`/`429`, `AbortError` -> `504` mapping, `normalizeProviderError`, and safe `res.text()` JSON fallback in `AICoachView.tsx`.
- **Verification**: Live `POST /api/ai/coach` returned grounded `200` reply using `gemini-4-hydrogen`.

### 4. [HIGH] Weak JSON Import Validation (`z.array(z.any())`)
- **Affected Files**: `/src/utils/analytics.ts`, `/src/utils/analytics.test.ts`
- **What Was Happening**: `ImportStateSchema` validated only top-level keys (`profile`, `settings`) while letting `z.array(z.any())` pass arbitrary malformed items inside `tasks`, `projects`, `courses`, etc., risking runtime UI crashes.
- **Fix Applied**: Defined strict Zod schemas for all 16 entity arrays (`GoalSchema`, `HabitSchema`, `HabitLogSchema`, `TaskSchema`, `ProjectSchema`, `IdeaSchema`, `LearningPathSchema`, `SkillSchema`, `CourseSchema`, `LearningSessionSchema`, `NoteSchema`, `ResourceSchema`, `FocusSessionSchema`, `DailyReviewSchema`, `WeeklyReviewSchema`, `AIMessageSchema`, `DashboardWidgetSchema`).
- **Verification**: Unit tested rejecting malformed task statuses and out-of-range course progress (`analytics.test.ts`); live Chromium Settings import rejected `/tmp/bad-backup.json` and accepted valid backup.

### 5. [HIGH] Unsafe URL Scheme (`javascript:`) Rendering in Course Links
- **Affected Files**: `/src/views/LearningLabView.tsx`, `/src/views/ProjectStudioView.tsx`, `/src/views/SecondBrainView.tsx`, `/src/utils/analytics.ts`
- **What Was Happening**: `LearningLabView.tsx` rendered `<a href={course.url}>` without verifying `http:`/`https:`, allowing `javascript:` URLs via imported backups or form input.
- **Fix Applied**: Centralized `isSafeHttpUrl` in `/src/utils/analytics.ts` and enforced it on both input submission/editing and anchor rendering in `LearningLabView.tsx`, `ProjectStudioView.tsx`, and `SecondBrainView.tsx`.
- **Verification**: Unit tested (`analytics.test.ts`) + verified in headless Chromium (`javascript:alert(1)` blocked on Add Course).

### 6. [HIGH] Dangling Foreign References on Project, Habit, and Task Deletion
- **Affected Files**: `/src/utils/analytics.ts`, `/src/views/ProjectStudioView.tsx`, `/src/views/LifeSystemView.tsx`, `/src/views/LearningLabView.tsx`
- **What Was Happening**: Deleting a project left orphaned `projectId` / `linkedProjectId` / `associatedProjectIds` across tasks, notes, resources, focus sessions, skills, learning modules, and promoted ideas. Deleting a habit left orphaned `habitLogs`; deleting a task left orphaned `taskId` in `focusSessions`.
- **Fix Applied**: Added pure helpers `deleteProjectWithCleanup`, `deleteHabitWithCleanup`, and `deleteTaskWithCleanup` in `/src/utils/analytics.ts` and wired them across `ProjectStudioView`, `LifeSystemView`, and `LearningLabView`.
- **Verification**: Unit tested (`analytics.test.ts`) + live Chromium delete checks.

### 7. [HIGH] Supabase Schema Gaps (`ideas` Table, Missing Indexes, Triggers & `WITH CHECK` RLS)
- **Affected Files**: `/supabase/migrations/001_initial_schema.sql`
- **What Was Happening**: `public.ideas` table was missing; foreign keys and date columns lacked B-tree indexes; RLS policies omitted explicit `WITH CHECK`; several tables lacked `created_at`/`updated_at` and update triggers.
- **Fix Applied**: Added `public.ideas`, 24 indexes, `public.set_updated_at()` trigger function + triggers, `CHECK` constraints, and explicit `USING` + `WITH CHECK` RLS policies across all 19 tables.
- **Verification**: Static SQL audit complete; live database execution pending Supabase provisioning (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`).

---

## Medium-Priority Issues (Fixed vs. Remaining)

### Fixed in Code
- **Impure Timer State Updater & Auto-Log Gap (`/src/hooks/useAppState.ts`)**: Removed `setTimerRunning(false)` from inside `setTimerSecondsLeft` state updater and added a dedicated `useEffect` that cleanly stops and logs the completed `FocusSession` when countdown reaches `00:00`, plus functional task lookup inside `updateState`.
- **Incomplete Edit / Archive / Delete UI Controls**:
  - `LifeSystemView.tsx`: Added Edit Task modal, Edit + Archive/Restore Habit controls, Edit + Status Goal modal.
  - `LearningLabView.tsx`: Added Course Edit & Delete, Study Session Delete, Lesson Delete, Stage Add, and Roadmap Delete.
  - `ProjectStudioView.tsx`: Added Milestone Delete, Decision Delete, Project Resources Add/Delete, and Kanban Task Edit/Delete modal.
  - `SecondBrainView.tsx`: Exposed `linkedLearningPathId` and `linkedSkillId` selectors in Note editor.
- **Stale Review Form State After Import/Reset (`/src/views/LifeSystemView.tsx`, `/src/views/AnalyticsView.tsx`)**: Added `useEffect` synchronization for Daily Review and Weekly Review inputs.
- **Quick Capture Top-3 Limit Enforcement (`/src/components/GlobalOverlays.tsx`)**: Prevented adding a 4th active Top-3 task via Quick Capture.
- **RTL Logical Alignment Fixes (`/src/views/SecondBrainView.tsx`, `/src/views/AICoachView.tsx`, `/src/components/GlobalOverlays.tsx`)**: Switched hardcoded `left-3`/`pl-9`/`ml-8`/`mr-4`/`text-left` to RTL-safe `start-3`/`ps-9`/`ms-8`/`me-4`/`text-start`.

### Remaining Open Issues (Documented for Next Phase)
1. **[HIGH/ARCH — External Config Required] Live Remote Supabase Sync Not Wired**: Storage currently uses `localStorage` only; `@supabase/supabase-js` client, Auth UI, and bidirectional sync repository are not yet installed/wired.
2. **[MEDIUM — UX] Partial Arabic Localization Outside Dashboard & Shell**: `WorkspaceShell` and `DashboardView` translate dynamically into Arabic, whereas internal labels/headings in `LifeSystemView`, `LearningLabView`, `ProjectStudioView`, `SecondBrainView`, `AnalyticsView`, `AICoachView`, and `SettingsView` remain in English when `dir="rtl"` is active.
3. **[MEDIUM — Security / Multi-User] Express `/api/ai/coach` Lacks User Auth Middleware**: Acceptable for single-user local or private Cloud Run preview, but multi-user SaaS hosting requires verifying Supabase Auth JWTs on `/api/ai/coach`.
4. **[LOW — Build Optimization] Main Client Bundle Size Warning**: `vite build` outputs `dist/assets/index-*.js` at ~842 kB (216 kB gzipped); route-level `React.lazy` code-splitting can reduce initial bundle weight.
