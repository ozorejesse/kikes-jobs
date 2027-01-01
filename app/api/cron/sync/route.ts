
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  classifyJob,
  normalizeJob,
  type Job,
} from "../../../../lib/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type RawJob = {
  title?: string;
  company_name?: string;
  company?: string | { name?: string };
  candidate_required_location?: string;
  location?: string;
  description?: string;
  url?: string;
  job_url?: string;
  salary?: string;
  category?: string;
  job_type?: string;
  employment_type?: string;
  publication_date?: string;
  remote?: boolean;
};

function supabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Supabase environment variables are missing.");
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function companyName(job: RawJob): string {
  if (typeof job.company === "string") return job.company;

  return job.company?.name || job.company_name || "Unknown company";
}

function normalizeDescription(value?: string): string {
  return (value || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "KikesJobs/1.0",
    },
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Feed returned HTTP ${response.status}`);
  }

  return response.json();
}

async function remotiveJobs(): Promise<RawJob[]> {
  const data = (await fetchJson(
    "https://remotive.com/api/remote-jobs?limit=100"
  )) as { jobs?: RawJob[] };

  return (data.jobs || []).map((job) => ({
    ...job,
    company_name: job.company_name || companyName(job),
    location: job.candidate_required_location || job.location,
    remote: true,
  }));
}

async function arbeitnowJobs(): Promise<RawJob[]> {
  const data = (await fetchJson(
    "https://www.arbeitnow.com/api/job-board-api"
  )) as { data?: RawJob[] };

  return (data.data || []).map((job) => ({
    ...job,
    company_name: companyName(job),
    remote: true,
  }));
}

async function himalayasJobs(): Promise<RawJob[]> {
  const data = (await fetchJson(
    "https://himalayas.app/jobs/api?limit=100"
  )) as { jobs?: RawJob[] };

  return (data.jobs || []).map((job) => ({
    ...job,
    company_name: companyName(job),
    remote: true,
  }));
}

async function getAllJobs() {
  const sources = [
    { name: "Remotive", run: remotiveJobs },
    { name: "Arbeitnow", run: arbeitnowJobs },
    { name: "Himalayas", run: himalayasJobs },
  ];

  const results = await Promise.allSettled(
    sources.map(async (source) => ({
      source: source.name,
      jobs: await source.run(),
    }))
  );

  const successful = results
    .filter(
      (
        result
      ): result is PromiseFulfilledResult<{
        source: string;
        jobs: RawJob[];
      }> => result.status === "fulfilled"
    )
    .flatMap((result) =>
      result.value.jobs.map((job) => ({
        ...job,
        source: result.value.source,
      }))
    );

  if (successful.length === 0) {
    throw new Error("All job sources failed.");
  }

  return successful;
}

function isNigeriaEligible(job: RawJob): boolean {
  const text = [
    job.location || "",
    job.candidate_required_location || "",
    normalizeDescription(job.description),
  ]
    .join(" ")
    .toLowerCase();

  // Explicit restrictions take priority.
  if (
    /\b(us only|usa only|united states only|uk only|canada only|must reside in the us|must be based in the us|eu only|europe only)\b/i.test(
      text
    )
  ) {
    return false;
  }

  const global =
    /\b(worldwide|anywhere|global|open globally|all countries)\b/i.test(
      text
    );

  const africa =
    /\b(africa|african countries|sub.saharan africa|emea)\b/i.test(text);

  const nigeria =
    /\b(nigeria|nigerian applicants|nigerian residents)\b/i.test(text);

  const location = (job.location || "").toLowerCase();

  return (
    global ||
    africa ||
    nigeria ||
    /\bworldwide\b/i.test(location)
  );
}

function isRemoteJob(job: RawJob): boolean {
  const text = [
    job.location || "",
    job.candidate_required_location || "",
    job.description || "",
  ].join(" ");

  return (
    job.remote === true ||
    /\b(remote|fully remote|work from home|distributed team)\b/i.test(
      text
    )
  );
}

function prepareJob(raw: RawJob, source: string) {
  const job = normalizeJob({
    title: raw.title,
    company: companyName(raw),
    location:
      raw.candidate_required_location || raw.location || "Remote",
    description: normalizeDescription(raw.description),
    url: raw.url || raw.job_url,
    salary: raw.salary,
    category: raw.category,
    employment_type: raw.employment_type || raw.job_type,
    remote: isRemoteJob(raw),
    source,
  });

  if (!job) return null;

  if (!isNigeriaEligible(raw)) return null;

  return {
    ...job,
    match_profiles: classifyJob({
      title: job.title,
      company: job.company,
      location: job.location,
      description: job.description,
      url: job.url,
      salary: job.salary,
      category: job.category,
      employment_type: job.employment_type,
      remote: job.remote,
      source,
    }),
    source,
    remote: true,
    external_published_at: raw.publication_date || null,
  };
}

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET;

  if (!secret) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured." },
      { status: 500 }
    );
  }

  const authorization = request.headers.get("authorization");

  if (authorization !== `Bearer ${secret}`) {
    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 401 }
    );
  }

  const supabase = supabaseClient();

  const startedAt = new Date().toISOString();

  const { data: syncRun, error: runError } = await supabase
    .from("sync_runs")
    .insert({
      status: "running",
      started_at: startedAt,
    })
    .select("id")
    .single();

  if (runError) {
    console.error("Unable to create sync run:", runError.message);

    return NextResponse.json(
      { error: "Unable to start sync." },
      { status: 500 }
    );
  }

  try {
    const rawJobs = await getAllJobs();

    const prepared = rawJobs
      .map((job) => prepareJob(job, String(job.source || "Unknown")))
      .filter(
        (job): job is NonNullable<typeof job> =>
          job !== null &&
          Array.isArray(job.match_profiles) &&
          job.match_profiles.length > 0
      );

    const deduplicated = Array.from(
      new Map(prepared.map((job) => [job.url, job])).values()
    );

    const urls = deduplicated.map((job) => job.url);

    const { data: existingJobs, error: lookupError } = await supabase
      .from("jobs")
      .select("url, found_at")
      .in("url", urls.length ? urls : [""]);

    if (lookupError) throw lookupError;

    const foundDates = new Map(
      (existingJobs || []).map((job) => [job.url, job.found_at])
    );

    const now = new Date().toISOString();

    const rows = deduplicated.map((job) => ({
      ...job,
      found_at: foundDates.get(job.url) || now,
      last_seen_at: now,
    }));

    const batchSize = 100;

    for (let index = 0; index < rows.length; index += batchSize) {
      const batch = rows.slice(index, index + batchSize);

      const { error } = await supabase.from("jobs").upsert(batch, {
        onConflict: "url",
        ignoreDuplicates: false,
      });

      if (error) throw error;
    }

    const { error: finishError } = await supabase
      .from("sync_runs")
      .update({
        status: "success",
        finished_at: new Date().toISOString(),
        jobs_found: rawJobs.length,
        jobs_saved: rows.length,
      })
      .eq("id", syncRun.id);

    if (finishError) throw finishError;

    return NextResponse.json({
      success: true,
      sources_checked: 3,
      jobs_discovered: rawJobs.length,
      relevant_jobs_saved: rows.length,
      jobs_rejected: rawJobs.length - rows.length,
    });
  } catch (error) {
    console.error("Job sync failed:", error);

    await supabase
      .from("sync_runs")
      .update({
        status: "failed",
        finished_at: new Date().toISOString(),
        error:
          error instanceof Error
            ? error.message
            : "Unknown sync error",
      })
      .eq("id", syncRun.id);

    return NextResponse.json(
      {
        error: "Job sync failed.",
        details:
          error instanceof Error
            ? error.message
            : "Unknown error",
      },
      { status: 500 }
    );
  }
}
