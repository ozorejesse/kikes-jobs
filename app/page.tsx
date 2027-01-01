
"use client";

import { useEffect, useMemo, useState } from "react";

type Profile = "both" | "kike" | "jesse";

type Job = {
  id: string;
  title: string;
  company: string;
  location?: string | null;
  salary?: string | null;
  description?: string | null;
  url: string;
  source?: string | null;
  employment_type?: string | null;
  match_profiles?: string[];
  found_at?: string | null;
  last_seen_at?: string | null;
};

type ApiResponse = {
  jobs?: Job[];
  latestSync?: {
    status?: string;
    finished_at?: string;
    created_at?: string;
  } | null;
  error?: string;
};

const PROFILE_INFO = {
  kike: {
    name: "Kike",
    subtitle: "Administration · HR · Data · Business Support",
    className: "kike",
  },
  jesse: {
    name: "Jesse",
    subtitle: "E-commerce · Marketplace · Commercial Analytics",
    className: "jesse",
  },
};

function formatDate(value?: string | null) {
  if (!value) return "Recently discovered";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Recently discovered";

  return date.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function CandidateBadge({ profiles }: { profiles: string[] }) {
  const hasKike = profiles.includes("kike");
  const hasJesse = profiles.includes("jesse");

  if (hasKike && hasJesse) {
    return <span className="candidate-badge both">BOTH PROFILES</span>;
  }

  if (hasKike) {
    return <span className="candidate-badge kike">KIKE</span>;
  }

  if (hasJesse) {
    return <span className="candidate-badge jesse">JESSE</span>;
  }

  return null;
}

function JobCard({ job }: { job: Job }) {
  const profiles = job.match_profiles ?? [];
  const hasKike = profiles.includes("kike");
  const hasJesse = profiles.includes("jesse");

  const cardClass =
    hasKike && hasJesse
      ? "job-card both"
      : hasKike
        ? "job-card kike"
        : "job-card jesse";

  return (
    <article className={cardClass}>
      <div className="job-card-top">
        <CandidateBadge profiles={profiles} />
        <span className="job-date">{formatDate(job.found_at)}</span>
      </div>

      <h2>{job.title}</h2>

      <p className="company-name">{job.company}</p>

      <div className="job-details">
        <span>📍 {job.location || "Remote"}</span>

        {job.salary && <span>💰 {job.salary}</span>}

        {job.employment_type && <span>💼 {job.employment_type}</span>}
      </div>

      {job.description && (
        <p className="job-description">
          {job.description.slice(0, 240)}
          {job.description.length > 240 ? "..." : ""}
        </p>
      )}

      <div className="job-card-bottom">
        <span className="job-source">{job.source || "Job listing"}</span>

        <a
          href={job.url}
          target="_blank"
          rel="noopener noreferrer"
          className="apply-button"
        >
          Apply now ↗
        </a>
      </div>
    </article>
  );
}

export default function HomePage() {
  const [profile, setProfile] = useState<Profile>("both");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let active = true;

    async function loadJobs() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch("/api/jobs", {
          cache: "no-store",
        });

        const data = (await response.json()) as ApiResponse;

        if (!response.ok) {
          throw new Error(data.error || "Unable to load jobs");
        }

        if (active) {
          setJobs(data.jobs ?? []);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load jobs"
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadJobs();

    return () => {
      active = false;
    };
  }, []);

  const visibleJobs = useMemo(() => {
    const query = search.trim().toLowerCase();

    return jobs
      .filter((job) => {
        const matchesProfile =
          profile === "both" ||
          (job.match_profiles ?? []).includes(profile);

        const matchesSearch =
          !query ||
          `${job.title} ${job.company} ${job.location ?? ""}`
            .toLowerCase()
            .includes(query);

        return matchesProfile && matchesSearch;
      })
      .sort((a, b) => {
        const dateA = new Date(a.found_at || 0).getTime();
        const dateB = new Date(b.found_at || 0).getTime();

        return dateB - dateA;
      });
  }, [jobs, profile, search]);

  const kikeCount = jobs.filter((job) =>
    (job.match_profiles ?? []).includes("kike")
  ).length;

  const jesseCount = jobs.filter((job) =>
    (job.match_profiles ?? []).includes("jesse")
  ).length;

  const bothCount = jobs.filter(
    (job) =>
      (job.match_profiles ?? []).includes("kike") &&
      (job.match_profiles ?? []).includes("jesse")
  ).length;

  return (
    <main className="site-container">
      <header className="site-header">
        <div>
          <p className="eyebrow">REMOTE CAREER OPPORTUNITIES</p>
          <h1>Kike&apos;s Jobs</h1>
          <p className="site-subtitle">
            Carefully matched remote opportunities for Kike and Jesse.
          </p>
        </div>

        <div className="total-jobs">
          <strong>{visibleJobs.length}</strong>
          <span>matching jobs</span>
        </div>
      </header>

      <section className="profile-section">
        <h2>Showing matches for</h2>

        <div className="profile-switch" role="group" aria-label="Candidate filter">
          <button
            type="button"
            className={profile === "both" ? "active both" : ""}
            onClick={() => setProfile("both")}
          >
            Both profiles
          </button>

          <button
            type="button"
            className={profile === "kike" ? "active kike" : ""}
            onClick={() => setProfile("kike")}
          >
            Kike
          </button>

          <button
            type="button"
            className={profile === "jesse" ? "active jesse" : ""}
            onClick={() => setProfile("jesse")}
          >
            Jesse
          </button>
        </div>

        <div className="profile-summary">
          <div className="profile-summary-item kike">
            <strong>Kike</strong>
            <span>{kikeCount} matching listings</span>
          </div>

          <div className="profile-summary-item jesse">
            <strong>Jesse</strong>
            <span>{jesseCount} matching listings</span>
          </div>

          <div className="profile-summary-item both">
            <strong>Both</strong>
            <span>{bothCount} shared listings</span>
          </div>
        </div>
      </section>

      <section className="jobs-section">
        <div className="jobs-heading">
          <div>
            <h2>Latest opportunities</h2>
            <p>Newest discovered jobs appear first.</p>
          </div>

          <input
            type="search"
            placeholder="Search jobs or companies..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search jobs"
          />
        </div>

        {loading && (
          <div className="empty-state">
            Loading matching opportunities...
          </div>
        )}

        {error && (
          <div className="error-state">
            {error}
          </div>
        )}

        {!loading && !error && visibleJobs.length === 0 && (
          <div className="empty-state">
            <h3>No matching jobs found</h3>
            <p>
              No listings currently match this candidate filter.
              Check again after the next successful job sync.
            </p>
          </div>
        )}

        {!loading && !error && visibleJobs.length > 0 && (
          <div className="jobs-grid">
            {visibleJobs.map((job) => (
              <JobCard key={job.id || job.url} job={job} />
            ))}
          </div>
        )}
      </section>

      <footer className="site-footer">
        Kike&apos;s Jobs · Remote opportunities for Nigeria-eligible candidates
      </footer>
    </main>
  );
}
