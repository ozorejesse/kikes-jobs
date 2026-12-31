create extension if not exists pgcrypto;

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  source_id text,
  title text not null,
  company text not null,
  location text,
  remote_type text not null default 'Remote',
  nigeria_eligibility text not null,
  description text,
  salary text,
  category text,
  apply_url text not null unique,
  posted_at timestamptz,
  found_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  status text not null default 'open' check (status in ('open','closed','needs_review')),
  match_profiles text[] not null default '{}',
  min_salary_ngn_monthly numeric,
  raw jsonb not null default '{}'::jsonb
);

create index if not exists jobs_found_at_idx on public.jobs (found_at desc);
create index if not exists jobs_status_idx on public.jobs (status);
create index if not exists jobs_company_idx on public.jobs (company);

create table if not exists public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  source_counts jsonb not null default '{}'::jsonb,
  inserted_count integer not null default 0,
  updated_count integer not null default 0,
  error text
);

alter table public.jobs enable row level security;
alter table public.sync_runs enable row level security;

-- Public visitors can read the catalogue. Writes are only performed by the server
-- using the Supabase service-role key (which must never be exposed to the browser).
create policy "Public can read jobs" on public.jobs for select using (true);
create policy "Public can read sync status" on public.sync_runs for select using (true);

-- For an existing project, this is safe to run more than once.
alter table public.jobs add column if not exists match_profiles text[] not null default '{}';
alter table public.jobs add column if not exists min_salary_ngn_monthly numeric;
create index if not exists jobs_match_profiles_idx on public.jobs using gin (match_profiles);
