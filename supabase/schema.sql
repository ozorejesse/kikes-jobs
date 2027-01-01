
-- Kike's Jobs: database schema
-- Safe, additive setup. Does not delete existing job records.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ==========================================
-- JOBS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS public.jobs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL,
    company text NOT NULL,
    location text,
    description text,
    url text NOT NULL,
    salary text,
    category text,
    employment_type text,
    source text,
    remote boolean NOT NULL DEFAULT false,
    match_profiles text[] NOT NULL DEFAULT '{}',
    external_published_at timestamptz,
    found_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Add missing columns to an existing jobs table.

ALTER TABLE public.jobs
    ADD COLUMN IF NOT EXISTS title text,
    ADD COLUMN IF NOT EXISTS company text,
    ADD COLUMN IF NOT EXISTS location text,
    ADD COLUMN IF NOT EXISTS description text,
    ADD COLUMN IF NOT EXISTS url text,
    ADD COLUMN IF NOT EXISTS salary text,
    ADD COLUMN IF NOT EXISTS category text,
    ADD COLUMN IF NOT EXISTS employment_type text,
    ADD COLUMN IF NOT EXISTS source text,
    ADD COLUMN IF NOT EXISTS remote boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS match_profiles text[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS external_published_at timestamptz,
    ADD COLUMN IF NOT EXISTS found_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS last_seen_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Prevent duplicate application URLs.

CREATE UNIQUE INDEX IF NOT EXISTS jobs_url_unique_idx
    ON public.jobs (url);

-- Improve candidate filtering and newest-first sorting.

CREATE INDEX IF NOT EXISTS jobs_match_profiles_idx
    ON public.jobs USING gin (match_profiles);

CREATE INDEX IF NOT EXISTS jobs_found_at_idx
    ON public.jobs (found_at DESC);

CREATE INDEX IF NOT EXISTS jobs_remote_idx
    ON public.jobs (remote);

-- ==========================================
-- SYNC RUNS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS public.sync_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    status text NOT NULL DEFAULT 'running',
    started_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    jobs_found integer NOT NULL DEFAULT 0,
    jobs_saved integer NOT NULL DEFAULT 0,
    error text,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.sync_runs
    ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'running',
    ADD COLUMN IF NOT EXISTS started_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS finished_at timestamptz,
    ADD COLUMN IF NOT EXISTS jobs_found integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS jobs_saved integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS error text,
    ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS sync_runs_created_at_idx
    ON public.sync_runs (created_at DESC);

-- ==========================================
-- SECURITY
-- ==========================================

ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_runs ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.jobs TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.sync_runs TO service_role;

-- The API uses the service-role key on the server.
-- Never expose that key in browser code.
