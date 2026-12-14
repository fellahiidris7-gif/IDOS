# PROJECT_CONTEXT.md

## Product Vision
**IDRIS OS** — *"Build Yourself. Build Your Future."*  
Core philosophy: **Less Planning. More Building.**  
A personal operating system unifying daily execution, structured AI learning, project delivery, second-brain knowledge management, and honest growth analytics in one minimalist workspace.

## User Profile (Initial Editable Configuration)
- **Academic**: Telecommunications Engineering student; completed CS50x; foundational Python, HTML, CSS, Flask, SQLite; 25+ AI certificates; progressing into Deep Learning, LLMs, RAG, and AI Agents.
- **Creative**: Graphic designer (branding, logos, posters, Swiss minimalist visual identities).
- **Active Projects**: BAYAN AI (Arabic AI education starting in Algeria), Kaidi (AI lesson assistant for Scout leaders), Coiso Art (graphic design portfolio), Scout Initiatives.
- **Priorities**: Consistent daily routines, deep concentration, sustainable balance, finishing projects before starting new ones.

## Technology Stack
- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React, Motion.
- **Backend**: Express (`server.ts`, `serverSecurity.ts`) running via `tsx` on port 3000 with Vite middleware in development, sliding-window rate limiting (IP + authenticated `user_id`), Supabase JWT verification on `/api/ai/coach`, and DNS/CIDR SSRF hardening.
- **AI Layer**: Server-side `@google/genai` SDK (`gemini-4-hydrogen` default, bounded exponential backoff retry on transient `503`/`429`) + origin-isolated OpenAI-compatible HTTP endpoint proxy.
- **Validation & Integrity**: Strict entity-level `zod` schemas on server endpoints and JSON backup import/export, URL scheme guards (`isSafeHttpUrl`), deterministic user-scoped UUID normalization (`src/services/syncMapper.ts`), and cascading relational cleanup helpers on delete (`src/utils/analytics.ts`).
- **Persistence & Cloud Synchronization**:
  - **Repository Layer (`src/services/storage.ts`, `src/services/supabaseClient.ts`, `src/services/supabaseRepository.ts`, `src/services/syncMapper.ts`)**: Dual-mode architecture retaining persistent `localStorage` (`idris_os_state_v1`, plus pre-sync backup `idris_os_local_pre_sync_backup_v1`) alongside real `@supabase/supabase-js` Authentication and 5-wave topological 19-table differential cloud synchronization (`supabase/migrations/001_initial_schema.sql`), with composite tenant-scoped FKs, JSONB reference ownership triggers, least-privilege role grants (`anon` revoked; `authenticated` DML under RLS), and idempotent Auth signup profile creation (`handle_new_user`).
  - **Offline & Conflict Resilience**: Pending offline flags auto-flush on `online` reconnect, composite natural-key deduplication prevents duplicate records, skeleton signup profile detection prevents false conflict warnings, and explicit user migration choices prevent silent data loss.

## Implemented Features
1. **Command Center Dashboard**: Answers the 5 core questions immediately; customizable widget visibility/order; Focus Timer with automatic session logging; Top 3 Priorities; Habits; Active Learning Roadmap; Active Projects; Deadlines; Recent Notes; Quick Stats; IDRIS AI recommendations.
2. **Life System**: Daily Top 3 selector, full task create/edit/delete CRUD & priorities, customizable habits (create/edit/archive/delete) with guilt-free explainable skipped days, editable/archivable goals, calendar schedule view, Pomodoro/deep work timer, daily reflection & energy/productivity self-assessment.
3. **Learning Lab**: Editable AI Learning Roadmap (stages/modules/lessons add/delete with estimated vs actual time and practical project links), 16-skill Visual Skill Matrix (proficiency 0–5, evidence, project links, assessment notes — course completion never auto-bumps skill level), Course Tracker (create/edit/complete/delete + URL safety check), Learning Sessions log (create/delete).
4. **Project Studio**: BAYAN AI, Kaidi, Coiso Art, Scout Initiatives + custom projects; Kanban board with full task edit/delete modal; full project brief (Vision, Problem, Objectives, Target Audience, Roadmap, Milestones add/toggle/delete, Resources add/delete, Decisions log/delete, Activity); computed Project Health indicator; Idea Inbox with promote-to-project flow; cascading project deletion cleanup.
5. **Second Brain**: Markdown notes with safe JSX preview, folders, tags, favorites, bookmarks, Prompt Library, Certificate Records, Resource Library, Quick Inbox, and editable relational links to Projects, Learning Paths, and Skills.
6. **Growth Analytics**: Weekly/Monthly/Yearly metrics computed solely from stored state, 7-day SVG activity chart, learning distribution, project progress bars, postponed task accountability, and state-synced 6-question Weekly Review.
7. **IDRIS AI Personal Coach**: 6 modes (Daily Planning, Learning Assistant, Project Assistant, Weekly Reflection, Knowledge Assistant, Accountability) grounded in real stored state with one-click editable action adoption and Supabase Bearer JWT forwarding when authenticated.
8. **Cloud Account, Migration & Sync Status**: Sidebar status indicator & Settings panel supporting Email/Password Sign In, Sign Up, Magic Link, Sign Out, Pre-Sync Local Backup recovery, and guided Local-to-Cloud migration across all 19 tables.
9. **Bilingual & Dual-Theme**: Full Light/Dark modes and English/Arabic (`dir="rtl"`) navigation shell & Dashboard localization.

## Known Limitations & Active Configuration Prerequisite
- **Live Cloud Verification Blocker**: Live cross-device persistence against the Supabase project could not be completed yet because `VITE_SUPABASE_URL` in the runtime environment currently points to a Supabase Dashboard webpage (`https://supabase.com/dashboard/project/...`) rather than the Project API URL (`https://<project-ref>.supabase.co`), which triggers CORS errors on auth requests. The client and server now detect and surface this exact misconfiguration clearly while keeping Local Mode functional.
- Full Arabic copy translation for secondary views (`LifeSystemView`, `LearningLabView`, `ProjectStudioView`, `SecondBrainView`, `AnalyticsView`, `AICoachView`, `SettingsView`) can expand beyond the navigation shell and Dashboard.
- Semantic vector search in Second Brain currently uses grounded keyword retrieval; `pgvector` embeddings can be attached to `notes` in Supabase when enabled.
