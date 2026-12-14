-- IDRIS OS PostgreSQL / Supabase Migration (001_initial_schema.sql)
-- Hardened multi-tenant schema, composite foreign keys, least-privilege grants,
-- and idempotent Auth signup profile provisioning.
-- Safe to run on a fresh Supabase project (PostgreSQL 15+) or re-run idempotently.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Core Trigger Helpers (immutable empty search_path for security)
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Tables (all 19 IDRIS OS tables with tenant-scoped composite FKs)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Idris',
  tagline text not null default 'Build Yourself. Build Your Future.',
  academic_background text not null default '',
  creative_background text not null default '',
  ambitions jsonb not null default '[]'::jsonb check (jsonb_typeof(ambitions) = 'array'),
  priorities jsonb not null default '[]'::jsonb check (jsonb_typeof(priorities) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null,
  status text not null check (status in ('active','planning','on_hold','completed','abandoned')),
  priority text not null check (priority in ('low','medium','high','critical')),
  vision text not null default '',
  problem text not null default '',
  objectives jsonb not null default '[]'::jsonb check (jsonb_typeof(objectives) = 'array'),
  target_audience text not null default '',
  next_milestone text not null default '',
  deadline date,
  notes text not null default '',
  attachments jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments) = 'array'),
  blockers jsonb not null default '[]'::jsonb check (jsonb_typeof(blockers) = 'array'),
  resources jsonb not null default '[]'::jsonb check (jsonb_typeof(resources) = 'array'),
  decisions jsonb not null default '[]'::jsonb check (jsonb_typeof(decisions) = 'array'),
  activity jsonb not null default '[]'::jsonb check (jsonb_typeof(activity) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_projects_id_user unique (id, user_id)
);

create table if not exists public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null,
  title text not null,
  due_date date not null,
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_project_milestones_project_owner
    foreign key (project_id, user_id)
    references public.projects(id, user_id)
    on delete cascade
);

create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  category text not null default 'General',
  promoted_to_project_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_ideas_promoted_project_owner
    foreign key (promoted_to_project_id, user_id)
    references public.projects(id, user_id)
    on delete set null (promoted_to_project_id)
);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  timeframe text not null check (timeframe in ('weekly','monthly','yearly')),
  category text not null,
  target_value numeric not null,
  current_value numeric not null default 0,
  unit text not null,
  due_date date not null,
  status text not null check (status in ('active','achieved','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text not null,
  frequency text not null check (frequency in ('daily','weekly','custom')),
  custom_days jsonb check (custom_days is null or jsonb_typeof(custom_days) = 'array'),
  target_per_week integer not null default 5 check (target_per_week between 1 and 7),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_habits_id_user unique (id, user_id)
);

create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null,
  log_date date not null,
  status text not null check (status in ('completed','skipped')),
  note text,
  created_at timestamptz not null default now(),
  unique (habit_id, log_date),
  constraint fk_habit_logs_habit_owner
    foreign key (habit_id, user_id)
    references public.habits(id, user_id)
    on delete cascade
);

create table if not exists public.learning_paths (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  is_dedicated_ai_roadmap boolean not null default false,
  prerequisite_skill_ids jsonb not null default '[]'::jsonb check (jsonb_typeof(prerequisite_skill_ids) = 'array'),
  stages jsonb not null default '[]'::jsonb check (jsonb_typeof(stages) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_learning_paths_id_user unique (id, user_id)
);

create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null,
  current_proficiency integer not null check (current_proficiency between 0 and 5),
  target_proficiency integer not null check (target_proficiency between 1 and 5),
  status text not null check (status in ('not_started','foundation','practicing','proficient','teaching')),
  evidence_of_competence text not null default '',
  associated_project_ids jsonb not null default '[]'::jsonb check (jsonb_typeof(associated_project_ids) = 'array'),
  assessment_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_skills_id_user unique (id, user_id)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  status text not null check (status in ('backlog','todo','in_progress','review','completed')),
  priority text not null check (priority in ('low','medium','high','critical')),
  is_top_three boolean not null default false,
  due_date date,
  scheduled_date date,
  estimated_minutes integer not null default 30 check (estimated_minutes > 0),
  project_id uuid,
  learning_path_id uuid,
  postponed_count integer not null default 0 check (postponed_count >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_tasks_id_user unique (id, user_id),
  constraint fk_tasks_project_owner
    foreign key (project_id, user_id)
    references public.projects(id, user_id)
    on delete set null (project_id),
  constraint fk_tasks_learning_path_owner
    foreign key (learning_path_id, user_id)
    references public.learning_paths(id, user_id)
    on delete set null (learning_path_id)
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  provider text not null,
  url text not null default '',
  start_date date not null,
  completion_date date,
  progress integer not null check (progress between 0 and 100),
  certificate_ref text,
  notes text not null default '',
  practical_assignments jsonb not null default '[]'::jsonb check (jsonb_typeof(practical_assignments) = 'array'),
  linked_skill_ids jsonb not null default '[]'::jsonb check (jsonb_typeof(linked_skill_ids) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_date date not null,
  subject text not null,
  duration_minutes integer not null check (duration_minutes > 0),
  what_was_learned text not null,
  what_remains_unclear text not null default '',
  next_action text not null default '',
  learning_path_id uuid,
  skill_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_learning_sessions_path_owner
    foreign key (learning_path_id, user_id)
    references public.learning_paths(id, user_id)
    on delete set null (learning_path_id),
  constraint fk_learning_sessions_skill_owner
    foreign key (skill_id, user_id)
    references public.skills(id, user_id)
    on delete set null (skill_id)
);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  content text not null default '',
  folder text not null default 'Inbox',
  tags jsonb not null default '[]'::jsonb check (jsonb_typeof(tags) = 'array'),
  note_type text not null default 'note' check (note_type in ('note','learning_note','project_doc','prompt','certificate','inbox')),
  is_favorite boolean not null default false,
  is_bookmarked boolean not null default false,
  linked_project_id uuid,
  linked_learning_path_id uuid,
  linked_skill_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_notes_project_owner
    foreign key (linked_project_id, user_id)
    references public.projects(id, user_id)
    on delete set null (linked_project_id),
  constraint fk_notes_learning_path_owner
    foreign key (linked_learning_path_id, user_id)
    references public.learning_paths(id, user_id)
    on delete set null (linked_learning_path_id),
  constraint fk_notes_skill_owner
    foreign key (linked_skill_id, user_id)
    references public.skills(id, user_id)
    on delete set null (linked_skill_id)
);

create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  url text not null,
  category text not null,
  notes text not null default '',
  is_bookmarked boolean not null default false,
  linked_skill_ids jsonb not null default '[]'::jsonb check (jsonb_typeof(linked_skill_ids) = 'array'),
  linked_project_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fk_resources_project_owner
    foreign key (linked_project_id, user_id)
    references public.projects(id, user_id)
    on delete set null (linked_project_id)
);

create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  duration_minutes integer not null check (duration_minutes > 0),
  session_type text not null check (session_type in ('pomodoro','deep_work')),
  task_id uuid,
  project_id uuid,
  completed_at timestamptz not null default now(),
  constraint fk_focus_sessions_task_owner
    foreign key (task_id, user_id)
    references public.tasks(id, user_id)
    on delete set null (task_id),
  constraint fk_focus_sessions_project_owner
    foreign key (project_id, user_id)
    references public.projects(id, user_id)
    on delete set null (project_id)
);

create table if not exists public.daily_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  review_date date not null,
  energy_level integer not null check (energy_level between 1 and 5),
  productivity_rating integer not null check (productivity_rating between 1 and 5),
  wins text not null default '',
  reflection text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, review_date)
);

create table if not exists public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  accomplished text not null default '',
  learned text not null default '',
  postponed text not null default '',
  distracted text not null default '',
  stop_doing text not null default '',
  next_week_priorities jsonb not null default '["","",""]'::jsonb check (jsonb_typeof(next_week_priorities) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null,
  role text not null check (role in ('user','assistant')),
  content text not null,
  provider text,
  model text,
  created_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'light',
  language text not null default 'en',
  focus_default_minutes integer not null default 25 check (focus_default_minutes between 5 and 120),
  break_minutes integer not null default 5 check (break_minutes between 1 and 60),
  dashboard_widgets jsonb not null default '[]'::jsonb check (jsonb_typeof(dashboard_widgets) = 'array'),
  ai_settings jsonb not null default '{}'::jsonb check (jsonb_typeof(ai_settings) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3. Idempotent Upgrade Path for Pre-Existing Installations
--    Upgrades legacy 1-column FKs to tenant-scoped composite FKs without
--    dropping tables or deleting existing records.
-- ---------------------------------------------------------------------------
do $$
declare
  v_old_fk record;
begin
  -- Ensure composite unique keys (id, user_id) exist on all parent tables
  if not exists (
    select 1 from pg_constraint
    where conname = 'uq_projects_id_user' and conrelid = 'public.projects'::regclass
  ) then
    alter table public.projects add constraint uq_projects_id_user unique (id, user_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'uq_habits_id_user' and conrelid = 'public.habits'::regclass
  ) then
    alter table public.habits add constraint uq_habits_id_user unique (id, user_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'uq_learning_paths_id_user' and conrelid = 'public.learning_paths'::regclass
  ) then
    alter table public.learning_paths add constraint uq_learning_paths_id_user unique (id, user_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'uq_skills_id_user' and conrelid = 'public.skills'::regclass
  ) then
    alter table public.skills add constraint uq_skills_id_user unique (id, user_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'uq_tasks_id_user' and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks add constraint uq_tasks_id_user unique (id, user_id);
  end if;

  -- Drop legacy single-column FKs pointing to domain parent tables (keep auth.users FKs)
  for v_old_fk in
    select
      c.conname,
      ns.nspname as schema_name,
      cls.relname as table_name
    from pg_constraint c
    join pg_namespace ns on ns.oid = c.connamespace
    join pg_class cls on cls.oid = c.conrelid
    where ns.nspname = 'public'
      and c.contype = 'f'
      and array_length(c.conkey, 1) = 1
      and c.confrelid in (
        'public.projects'::regclass,
        'public.habits'::regclass,
        'public.learning_paths'::regclass,
        'public.skills'::regclass,
        'public.tasks'::regclass
      )
  loop
    execute format(
      'alter table %I.%I drop constraint if exists %I',
      v_old_fk.schema_name,
      v_old_fk.table_name,
      v_old_fk.conname
    );
  end loop;

  -- Ensure all 13 composite tenant-scoped foreign keys exist
  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_project_milestones_project_owner' and conrelid = 'public.project_milestones'::regclass
  ) then
    alter table public.project_milestones
      add constraint fk_project_milestones_project_owner
      foreign key (project_id, user_id) references public.projects(id, user_id) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_ideas_promoted_project_owner' and conrelid = 'public.ideas'::regclass
  ) then
    alter table public.ideas
      add constraint fk_ideas_promoted_project_owner
      foreign key (promoted_to_project_id, user_id) references public.projects(id, user_id) on delete set null (promoted_to_project_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_habit_logs_habit_owner' and conrelid = 'public.habit_logs'::regclass
  ) then
    alter table public.habit_logs
      add constraint fk_habit_logs_habit_owner
      foreign key (habit_id, user_id) references public.habits(id, user_id) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_tasks_project_owner' and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint fk_tasks_project_owner
      foreign key (project_id, user_id) references public.projects(id, user_id) on delete set null (project_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_tasks_learning_path_owner' and conrelid = 'public.tasks'::regclass
  ) then
    alter table public.tasks
      add constraint fk_tasks_learning_path_owner
      foreign key (learning_path_id, user_id) references public.learning_paths(id, user_id) on delete set null (learning_path_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_learning_sessions_path_owner' and conrelid = 'public.learning_sessions'::regclass
  ) then
    alter table public.learning_sessions
      add constraint fk_learning_sessions_path_owner
      foreign key (learning_path_id, user_id) references public.learning_paths(id, user_id) on delete set null (learning_path_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_learning_sessions_skill_owner' and conrelid = 'public.learning_sessions'::regclass
  ) then
    alter table public.learning_sessions
      add constraint fk_learning_sessions_skill_owner
      foreign key (skill_id, user_id) references public.skills(id, user_id) on delete set null (skill_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_notes_project_owner' and conrelid = 'public.notes'::regclass
  ) then
    alter table public.notes
      add constraint fk_notes_project_owner
      foreign key (linked_project_id, user_id) references public.projects(id, user_id) on delete set null (linked_project_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_notes_learning_path_owner' and conrelid = 'public.notes'::regclass
  ) then
    alter table public.notes
      add constraint fk_notes_learning_path_owner
      foreign key (linked_learning_path_id, user_id) references public.learning_paths(id, user_id) on delete set null (linked_learning_path_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_notes_skill_owner' and conrelid = 'public.notes'::regclass
  ) then
    alter table public.notes
      add constraint fk_notes_skill_owner
      foreign key (linked_skill_id, user_id) references public.skills(id, user_id) on delete set null (linked_skill_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_resources_project_owner' and conrelid = 'public.resources'::regclass
  ) then
    alter table public.resources
      add constraint fk_resources_project_owner
      foreign key (linked_project_id, user_id) references public.projects(id, user_id) on delete set null (linked_project_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_focus_sessions_task_owner' and conrelid = 'public.focus_sessions'::regclass
  ) then
    alter table public.focus_sessions
      add constraint fk_focus_sessions_task_owner
      foreign key (task_id, user_id) references public.tasks(id, user_id) on delete set null (task_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'fk_focus_sessions_project_owner' and conrelid = 'public.focus_sessions'::regclass
  ) then
    alter table public.focus_sessions
      add constraint fk_focus_sessions_project_owner
      foreign key (project_id, user_id) references public.projects(id, user_id) on delete set null (project_id);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. JSONB Multi-Tenant Reference Integrity & Cascade Cleanup Triggers
--    Prevents skills, courses, learning_paths, and resources from referencing
--    projects or skills owned by another user inside JSONB arrays/nested modules.
-- ---------------------------------------------------------------------------
create or replace function public.validate_jsonb_tenant_references()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_elem text;
  v_uuid uuid;
  v_stage jsonb;
  v_module jsonb;
  v_project_id_text text;
  v_uuid_regex constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if tg_table_name = 'skills' then
    if new.associated_project_ids is not null then
      if jsonb_typeof(new.associated_project_ids) <> 'array' then
        raise exception 'skills.associated_project_ids must be a JSON array'
          using errcode = '22023';
      end if;
      for v_elem in select jsonb_array_elements_text(new.associated_project_ids) loop
        if v_elem !~* v_uuid_regex then
          raise exception 'Invalid UUID % in skills.associated_project_ids', v_elem
            using errcode = '22P02';
        end if;
        v_uuid := v_elem::uuid;
        if not exists (
          select 1 from public.projects p
          where p.id = v_uuid and p.user_id = new.user_id
        ) then
          raise exception 'Cross-tenant or missing project reference % in skills.associated_project_ids', v_uuid
            using errcode = '23503';
        end if;
      end loop;
    end if;

  elsif tg_table_name = 'courses' then
    if new.linked_skill_ids is not null then
      if jsonb_typeof(new.linked_skill_ids) <> 'array' then
        raise exception 'courses.linked_skill_ids must be a JSON array'
          using errcode = '22023';
      end if;
      for v_elem in select jsonb_array_elements_text(new.linked_skill_ids) loop
        if v_elem !~* v_uuid_regex then
          raise exception 'Invalid UUID % in courses.linked_skill_ids', v_elem
            using errcode = '22P02';
        end if;
        v_uuid := v_elem::uuid;
        if not exists (
          select 1 from public.skills s
          where s.id = v_uuid and s.user_id = new.user_id
        ) then
          raise exception 'Cross-tenant or missing skill reference % in courses.linked_skill_ids', v_uuid
            using errcode = '23503';
        end if;
      end loop;
    end if;

  elsif tg_table_name = 'resources' then
    if new.linked_skill_ids is not null then
      if jsonb_typeof(new.linked_skill_ids) <> 'array' then
        raise exception 'resources.linked_skill_ids must be a JSON array'
          using errcode = '22023';
      end if;
      for v_elem in select jsonb_array_elements_text(new.linked_skill_ids) loop
        if v_elem !~* v_uuid_regex then
          raise exception 'Invalid UUID % in resources.linked_skill_ids', v_elem
            using errcode = '22P02';
        end if;
        v_uuid := v_elem::uuid;
        if not exists (
          select 1 from public.skills s
          where s.id = v_uuid and s.user_id = new.user_id
        ) then
          raise exception 'Cross-tenant or missing skill reference % in resources.linked_skill_ids', v_uuid
            using errcode = '23503';
        end if;
      end loop;
    end if;

  elsif tg_table_name = 'learning_paths' then
    if new.prerequisite_skill_ids is not null then
      if jsonb_typeof(new.prerequisite_skill_ids) <> 'array' then
        raise exception 'learning_paths.prerequisite_skill_ids must be a JSON array'
          using errcode = '22023';
      end if;
      for v_elem in select jsonb_array_elements_text(new.prerequisite_skill_ids) loop
        if v_elem !~* v_uuid_regex then
          raise exception 'Invalid UUID % in learning_paths.prerequisite_skill_ids', v_elem
            using errcode = '22P02';
        end if;
        v_uuid := v_elem::uuid;
        if not exists (
          select 1 from public.skills s
          where s.id = v_uuid and s.user_id = new.user_id
        ) then
          raise exception 'Cross-tenant or missing skill reference % in learning_paths.prerequisite_skill_ids', v_uuid
            using errcode = '23503';
        end if;
      end loop;
    end if;

    if new.stages is not null then
      if jsonb_typeof(new.stages) <> 'array' then
        raise exception 'learning_paths.stages must be a JSON array'
          using errcode = '22023';
      end if;
      for v_stage in select jsonb_array_elements(new.stages) loop
        if jsonb_typeof(v_stage) = 'object' and jsonb_typeof(v_stage -> 'modules') = 'array' then
          for v_module in select jsonb_array_elements(v_stage -> 'modules') loop
            if jsonb_typeof(v_module) = 'object' and jsonb_typeof(v_module -> 'linkedProjectId') = 'string' then
              v_project_id_text := nullif(btrim(v_module ->> 'linkedProjectId'), '');
              if v_project_id_text is not null then
                if v_project_id_text !~* v_uuid_regex then
                  raise exception 'Invalid UUID % in learning_paths.stages.modules.linkedProjectId', v_project_id_text
                    using errcode = '22P02';
                end if;
                v_uuid := v_project_id_text::uuid;
                if not exists (
                  select 1 from public.projects p
                  where p.id = v_uuid and p.user_id = new.user_id
                ) then
                  raise exception 'Cross-tenant or missing project reference % in learning_paths.stages', v_uuid
                    using errcode = '23503';
                end if;
              end if;
            end if;
          end loop;
        end if;
      end loop;
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.cleanup_deleted_project_jsonb_refs()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.skills
  set associated_project_ids = associated_project_ids - old.id::text
  where user_id = old.user_id
    and associated_project_ids ? old.id::text;

  update public.learning_paths
  set stages = (
    select coalesce(
      jsonb_agg(
        case
          when jsonb_typeof(st) = 'object' and jsonb_typeof(st -> 'modules') = 'array' then
            jsonb_set(
              st,
              '{modules}',
              (
                select coalesce(
                  jsonb_agg(
                    case
                      when jsonb_typeof(m) = 'object' and (m ->> 'linkedProjectId') = old.id::text
                        then m - 'linkedProjectId'
                      else m
                    end
                  ),
                  '[]'::jsonb
                )
                from jsonb_array_elements(st -> 'modules') as m
              )
            )
          else st
        end
      ),
      '[]'::jsonb
    )
    from jsonb_array_elements(stages) as st
  )
  where user_id = old.user_id
    and stages::text like '%' || old.id::text || '%';

  return old;
end;
$$;

create or replace function public.cleanup_deleted_skill_jsonb_refs()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.courses
  set linked_skill_ids = linked_skill_ids - old.id::text
  where user_id = old.user_id
    and linked_skill_ids ? old.id::text;

  update public.resources
  set linked_skill_ids = linked_skill_ids - old.id::text
  where user_id = old.user_id
    and linked_skill_ids ? old.id::text;

  update public.learning_paths
  set prerequisite_skill_ids = prerequisite_skill_ids - old.id::text
  where user_id = old.user_id
    and prerequisite_skill_ids ? old.id::text;

  return old;
end;
$$;

drop trigger if exists trg_skills_validate_jsonb_refs on public.skills;
create trigger trg_skills_validate_jsonb_refs
  before insert or update on public.skills
  for each row execute function public.validate_jsonb_tenant_references();

drop trigger if exists trg_courses_validate_jsonb_refs on public.courses;
create trigger trg_courses_validate_jsonb_refs
  before insert or update on public.courses
  for each row execute function public.validate_jsonb_tenant_references();

drop trigger if exists trg_resources_validate_jsonb_refs on public.resources;
create trigger trg_resources_validate_jsonb_refs
  before insert or update on public.resources
  for each row execute function public.validate_jsonb_tenant_references();

drop trigger if exists trg_learning_paths_validate_jsonb_refs on public.learning_paths;
create trigger trg_learning_paths_validate_jsonb_refs
  before insert or update on public.learning_paths
  for each row execute function public.validate_jsonb_tenant_references();

drop trigger if exists trg_projects_cleanup_jsonb_refs on public.projects;
create trigger trg_projects_cleanup_jsonb_refs
  after delete on public.projects
  for each row execute function public.cleanup_deleted_project_jsonb_refs();

drop trigger if exists trg_skills_cleanup_jsonb_refs on public.skills;
create trigger trg_skills_cleanup_jsonb_refs
  after delete on public.skills
  for each row execute function public.cleanup_deleted_skill_jsonb_refs();

-- ---------------------------------------------------------------------------
-- 5. Safe Auth Signup Profile Provisioning (idempotent + failure-resilient)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_display_name text;
begin
  v_display_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(btrim(split_part(coalesce(new.email, ''), '@', 1)), ''),
    'Idris'
  );

  insert into public.profiles (
    id,
    name,
    tagline,
    academic_background,
    creative_background,
    ambitions,
    priorities
  )
  values (
    new.id,
    left(v_display_name, 120),
    'Build Yourself. Build Your Future.',
    '',
    '',
    '[]'::jsonb,
    '[]'::jsonb
  )
  on conflict (id) do nothing;

  return new;
exception
  when others then
    -- Never fail Supabase Auth user registration if profile bootstrap hits an unexpected error
    raise warning 'IDRIS OS handle_new_user profile bootstrap skipped for %: %', new.id, sqlerrm;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Idempotent backfill for any pre-existing auth.users missing a profile row
insert into public.profiles (id, name)
select
  u.id,
  left(
    coalesce(
      nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
      nullif(btrim(split_part(coalesce(u.email, ''), '@', 1)), ''),
      'Idris'
    ),
    120
  )
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 6. Performance & Composite Foreign Key Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_projects_user_status on public.projects(user_id, status);
create index if not exists idx_project_milestones_project on public.project_milestones(project_id, due_date);
create index if not exists idx_project_milestones_project_user on public.project_milestones(project_id, user_id);
create index if not exists idx_project_milestones_user on public.project_milestones(user_id);
create index if not exists idx_ideas_user on public.ideas(user_id, created_at desc);
create index if not exists idx_ideas_promoted_project on public.ideas(promoted_to_project_id);
create index if not exists idx_ideas_promoted_project_user on public.ideas(promoted_to_project_id, user_id);
create index if not exists idx_goals_user_status on public.goals(user_id, status);
create index if not exists idx_habits_user on public.habits(user_id, archived);
create index if not exists idx_habit_logs_user_date on public.habit_logs(user_id, log_date desc);
create index if not exists idx_habit_logs_habit on public.habit_logs(habit_id);
create index if not exists idx_habit_logs_habit_user on public.habit_logs(habit_id, user_id);
create index if not exists idx_learning_paths_user on public.learning_paths(user_id);
create index if not exists idx_tasks_user_status on public.tasks(user_id, status);
create index if not exists idx_tasks_due_date on public.tasks(user_id, due_date);
create index if not exists idx_tasks_project on public.tasks(project_id);
create index if not exists idx_tasks_project_user on public.tasks(project_id, user_id);
create index if not exists idx_tasks_learning_path on public.tasks(learning_path_id);
create index if not exists idx_tasks_learning_path_user on public.tasks(learning_path_id, user_id);
create index if not exists idx_skills_user on public.skills(user_id);
create index if not exists idx_courses_user on public.courses(user_id);
create index if not exists idx_learning_sessions_user_date on public.learning_sessions(user_id, session_date desc);
create index if not exists idx_learning_sessions_path on public.learning_sessions(learning_path_id);
create index if not exists idx_learning_sessions_path_user on public.learning_sessions(learning_path_id, user_id);
create index if not exists idx_learning_sessions_skill on public.learning_sessions(skill_id);
create index if not exists idx_learning_sessions_skill_user on public.learning_sessions(skill_id, user_id);
create index if not exists idx_notes_user_updated on public.notes(user_id, updated_at desc);
create index if not exists idx_notes_project on public.notes(linked_project_id);
create index if not exists idx_notes_project_user on public.notes(linked_project_id, user_id);
create index if not exists idx_notes_path on public.notes(linked_learning_path_id);
create index if not exists idx_notes_path_user on public.notes(linked_learning_path_id, user_id);
create index if not exists idx_notes_skill on public.notes(linked_skill_id);
create index if not exists idx_notes_skill_user on public.notes(linked_skill_id, user_id);
create index if not exists idx_resources_user on public.resources(user_id);
create index if not exists idx_resources_project on public.resources(linked_project_id);
create index if not exists idx_resources_project_user on public.resources(linked_project_id, user_id);
create index if not exists idx_focus_sessions_user_completed on public.focus_sessions(user_id, completed_at desc);
create index if not exists idx_focus_sessions_task on public.focus_sessions(task_id);
create index if not exists idx_focus_sessions_task_user on public.focus_sessions(task_id, user_id);
create index if not exists idx_focus_sessions_project on public.focus_sessions(project_id);
create index if not exists idx_focus_sessions_project_user on public.focus_sessions(project_id, user_id);
create index if not exists idx_ai_conversations_user_created on public.ai_conversations(user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 7. Updated_at Triggers
-- ---------------------------------------------------------------------------
drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at before update on public.projects for each row execute function public.set_updated_at();

drop trigger if exists trg_project_milestones_updated_at on public.project_milestones;
create trigger trg_project_milestones_updated_at before update on public.project_milestones for each row execute function public.set_updated_at();

drop trigger if exists trg_ideas_updated_at on public.ideas;
create trigger trg_ideas_updated_at before update on public.ideas for each row execute function public.set_updated_at();

drop trigger if exists trg_goals_updated_at on public.goals;
create trigger trg_goals_updated_at before update on public.goals for each row execute function public.set_updated_at();

drop trigger if exists trg_habits_updated_at on public.habits;
create trigger trg_habits_updated_at before update on public.habits for each row execute function public.set_updated_at();

drop trigger if exists trg_learning_paths_updated_at on public.learning_paths;
create trigger trg_learning_paths_updated_at before update on public.learning_paths for each row execute function public.set_updated_at();

drop trigger if exists trg_tasks_updated_at on public.tasks;
create trigger trg_tasks_updated_at before update on public.tasks for each row execute function public.set_updated_at();

drop trigger if exists trg_skills_updated_at on public.skills;
create trigger trg_skills_updated_at before update on public.skills for each row execute function public.set_updated_at();

drop trigger if exists trg_courses_updated_at on public.courses;
create trigger trg_courses_updated_at before update on public.courses for each row execute function public.set_updated_at();

drop trigger if exists trg_learning_sessions_updated_at on public.learning_sessions;
create trigger trg_learning_sessions_updated_at before update on public.learning_sessions for each row execute function public.set_updated_at();

drop trigger if exists trg_notes_updated_at on public.notes;
create trigger trg_notes_updated_at before update on public.notes for each row execute function public.set_updated_at();

drop trigger if exists trg_resources_updated_at on public.resources;
create trigger trg_resources_updated_at before update on public.resources for each row execute function public.set_updated_at();

drop trigger if exists trg_daily_reviews_updated_at on public.daily_reviews;
create trigger trg_daily_reviews_updated_at before update on public.daily_reviews for each row execute function public.set_updated_at();

drop trigger if exists trg_weekly_reviews_updated_at on public.weekly_reviews;
create trigger trg_weekly_reviews_updated_at before update on public.weekly_reviews for each row execute function public.set_updated_at();

drop trigger if exists trg_user_settings_updated_at on public.user_settings;
create trigger trg_user_settings_updated_at before update on public.user_settings for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 8. Row Level Security & Owner-Scoped Policies (to authenticated)
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_milestones enable row level security;
alter table public.ideas enable row level security;
alter table public.goals enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.learning_paths enable row level security;
alter table public.tasks enable row level security;
alter table public.skills enable row level security;
alter table public.courses enable row level security;
alter table public.learning_sessions enable row level security;
alter table public.notes enable row level security;
alter table public.resources enable row level security;
alter table public.focus_sessions enable row level security;
alter table public.daily_reviews enable row level security;
alter table public.weekly_reviews enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.user_settings enable row level security;

drop policy if exists "owner_profiles" on public.profiles;
create policy "owner_profiles" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "owner_projects" on public.projects;
create policy "owner_projects" on public.projects
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_project_milestones" on public.project_milestones;
create policy "owner_project_milestones" on public.project_milestones
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_ideas" on public.ideas;
create policy "owner_ideas" on public.ideas
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_goals" on public.goals;
create policy "owner_goals" on public.goals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_habits" on public.habits;
create policy "owner_habits" on public.habits
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_habit_logs" on public.habit_logs;
create policy "owner_habit_logs" on public.habit_logs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_learning_paths" on public.learning_paths;
create policy "owner_learning_paths" on public.learning_paths
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_tasks" on public.tasks;
create policy "owner_tasks" on public.tasks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_skills" on public.skills;
create policy "owner_skills" on public.skills
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_courses" on public.courses;
create policy "owner_courses" on public.courses
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_learning_sessions" on public.learning_sessions;
create policy "owner_learning_sessions" on public.learning_sessions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_notes" on public.notes;
create policy "owner_notes" on public.notes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_resources" on public.resources;
create policy "owner_resources" on public.resources
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_focus_sessions" on public.focus_sessions;
create policy "owner_focus_sessions" on public.focus_sessions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_daily_reviews" on public.daily_reviews;
create policy "owner_daily_reviews" on public.daily_reviews
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_weekly_reviews" on public.weekly_reviews;
create policy "owner_weekly_reviews" on public.weekly_reviews
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_ai_conversations" on public.ai_conversations;
create policy "owner_ai_conversations" on public.ai_conversations
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "owner_user_settings" on public.user_settings;
create policy "owner_user_settings" on public.user_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 9. Explicit Database Privileges (anon locked out; RLS governs authenticated)
-- ---------------------------------------------------------------------------
revoke all on schema public from public;
grant usage on schema public to anon, authenticated, service_role;

-- Revoke all table privileges from PUBLIC & anon across all 19 workspace tables;
-- grant strictly DML (SELECT, INSERT, UPDATE, DELETE) to authenticated;
-- grant full administrative privileges to service_role.
revoke all on table
  public.profiles,
  public.projects,
  public.project_milestones,
  public.ideas,
  public.goals,
  public.habits,
  public.habit_logs,
  public.learning_paths,
  public.tasks,
  public.skills,
  public.courses,
  public.learning_sessions,
  public.notes,
  public.resources,
  public.focus_sessions,
  public.daily_reviews,
  public.weekly_reviews,
  public.ai_conversations,
  public.user_settings
from public, anon;

grant select, insert, update, delete on table
  public.profiles,
  public.projects,
  public.project_milestones,
  public.ideas,
  public.goals,
  public.habits,
  public.habit_logs,
  public.learning_paths,
  public.tasks,
  public.skills,
  public.courses,
  public.learning_sessions,
  public.notes,
  public.resources,
  public.focus_sessions,
  public.daily_reviews,
  public.weekly_reviews,
  public.ai_conversations,
  public.user_settings
to authenticated;

grant all privileges on table
  public.profiles,
  public.projects,
  public.project_milestones,
  public.ideas,
  public.goals,
  public.habits,
  public.habit_logs,
  public.learning_paths,
  public.tasks,
  public.skills,
  public.courses,
  public.learning_sessions,
  public.notes,
  public.resources,
  public.focus_sessions,
  public.daily_reviews,
  public.weekly_reviews,
  public.ai_conversations,
  public.user_settings
to service_role;

-- Lock down trigger & security-definer functions from direct RPC invocation
revoke all on function public.set_updated_at() from public, anon, authenticated;
grant execute on function public.set_updated_at() to service_role;

revoke all on function public.validate_jsonb_tenant_references() from public, anon, authenticated;
grant execute on function public.validate_jsonb_tenant_references() to service_role;

revoke all on function public.cleanup_deleted_project_jsonb_refs() from public, anon, authenticated;
grant execute on function public.cleanup_deleted_project_jsonb_refs() to service_role;

revoke all on function public.cleanup_deleted_skill_jsonb_refs() from public, anon, authenticated;
grant execute on function public.cleanup_deleted_skill_jsonb_refs() to service_role;

revoke all on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.handle_new_user() to service_role;
