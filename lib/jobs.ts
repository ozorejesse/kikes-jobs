
export type CandidateProfile = "kike" | "jesse";

export type Job = {
  id?: string;
  title: string;
  company: string;
  location?: string | null;
  description?: string | null;
  url: string;
  salary?: string | null;
  category?: string | null;
  employment_type?: string | null;
  remote?: boolean;
  match_profiles?: CandidateProfile[];
  found_at?: string;
  last_seen_at?: string;
  source?: string;
};

type JobInput = {
  title?: string | null;
  company?: string | null;
  location?: string | null;
  description?: string | null;
  url?: string | null;
  salary?: string | null;
  category?: string | null;
  employment_type?: string | null;
  remote?: boolean;
  source?: string | null;
};

const EXCLUDED_TITLE = [
  /\bmarketing\b/i,
  /\bdigital marketing\b/i,
  /\bperformance marketing\b/i,
  /\bsocial media\b/i,
  /\bseo\b/i,
  /\bsem\b/i,
  /\bbrand manager\b/i,
  /\bcontent creator\b/i,
  /\bcopywriter\b/i,
  /\bpublic relations\b/i,
  /\bcommunications specialist\b/i,
  /\baccount executive\b/i,
  /\bsales representative\b/i,
  /\bbusiness development\b/i,
  /\bcold caller\b/i,
  /\btalent acquisition\b/i,
  /\btalent partner\b/i,
  /\brecruiter\b/i,
  /\bcyber ?security\b/i,
  /\bcloud security\b/i,
  /\bincident response\b/i,
  /\bnetwork engineer\b/i,
  /\bsoftware engineer\b/i,
  /\bsoftware developer\b/i,
  /\bfrontend developer\b/i,
  /\bbackend developer\b/i,
  /\bgraphic designer\b/i,
  /\bvideo editor\b/i,
  /\bcall center\b/i,
  /\bcustomer support\b/i,
];

const EXCLUDED_SENIORITY =
  /\b(senior|sr\.?|lead|principal|director|head of|chief|vice president|vp)\b/i;

// Kike: administration, business management and data career transition.
const KIKE_ROLES = [
  /\bjunior data analyst\b/i,
  /\bentry.level data analyst\b/i,
  /\bdata analyst assistant\b/i,
  /\breporting analyst\b/i,
  /\breporting assistant\b/i,
  /\bbi analyst\b/i,
  /\bbusiness intelligence analyst\b/i,
  /\bmis analyst\b/i,
  /\bmis assistant\b/i,
  /\bdata operations associate\b/i,
  /\bdata operations assistant\b/i,
  /\bdata assistant\b/i,
  /\badministrative assistant\b/i,
  /\badministrative coordinator\b/i,
  /\boffice administrator\b/i,
  /\boffice assistant\b/i,
  /\blegal secretary\b/i,
  /\bexecutive assistant\b/i,
  /\bvirtual assistant\b/i,
  /\bproject coordinator\b/i,
  /\bproject assistant\b/i,
  /\bproject administrator\b/i,
  /\boperations assistant\b/i,
  /\boperations coordinator\b/i,
  /\boperations administrator\b/i,
  /\bbusiness support officer\b/i,
  /\bbusiness support associate\b/i,
  /\bbusiness support assistant\b/i,
  /\bbusiness assistant\b/i,
  /\bhr assistant\b/i,
  /\bhr administrator\b/i,
  /\bhr operations associate\b/i,
  /\bhr coordinator\b/i,
  /\brecruitment coordinator\b/i,
  /\bresearch assistant\b/i,
  /\bprogram coordinator\b/i,
  /\bprogramme coordinator\b/i,
  /\bworkforce management analyst\b/i,
  /\bclient onboarding specialist\b/i,
  /\bcrm administrator\b/i,
];

// Jesse: e-commerce, marketplace and commercial analytics.
const JESSE_ROLES = [
  /\bbusiness analyst\b/i,
  /\bdata analyst\b/i,
  /\be.commerce analyst\b/i,
  /\bmarketplace analyst\b/i,
  /\bmarketplace operations specialist\b/i,
  /\bmarketplace specialist\b/i,
  /\be.commerce operations specialist\b/i,
  /\bmarketplace manager\b/i,
  /\be.commerce manager\b/i,
  /\brevenue operations analyst\b/i,
  /\brevenue operations specialist\b/i,
  /\bsales operations analyst\b/i,
  /\bbusiness operations analyst\b/i,
  /\bpricing analyst\b/i,
  /\binventory analyst\b/i,
  /\bcommercial analyst\b/i,
  /\bsales analyst\b/i,
  /\bsql analyst\b/i,
  /\bproduct data analyst\b/i,
  /\bcatalog specialist\b/i,
  /\bcatalogue specialist\b/i,
];

function matchesAny(title: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(title));
}

export function matchedProfiles(
  title: string,
  _category = "",
  _description = ""
): CandidateProfile[] {
  const cleanTitle = title
    .toLowerCase()
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleanTitle) return [];

  if (matchesAny(cleanTitle, EXCLUDED_TITLE)) return [];

  if (EXCLUDED_SENIORITY.test(cleanTitle)) return [];

  const matches: CandidateProfile[] = [];

  if (matchesAny(cleanTitle, KIKE_ROLES)) {
    matches.push("kike");
  }

  if (matchesAny(cleanTitle, JESSE_ROLES)) {
    matches.push("jesse");
  }

  return matches;
}

export function isRemoteEligible(job: JobInput): boolean {
  const text = [
    job.location ?? "",
    job.description ?? "",
    job.category ?? "",
  ].join(" ").toLowerCase();

  const remote =
    job.remote === true ||
    /\b(remote|work from home|distributed|fully remote)\b/i.test(text);

  if (!remote) return false;

  const nigeriaEligible =
    /\b(nigeria|nigerian|africa|worldwide|anywhere|global|emea|worldwide remote)\b/i.test(
      text
    );

  return nigeriaEligible;
}

export function classifyJob(job: JobInput): CandidateProfile[] {
  if (!job.title) return [];

  if (!isRemoteEligible(job)) return [];

  return matchedProfiles(
    job.title,
    job.category ?? "",
    job.description ?? ""
  );
}

export function normalizeJob(job: JobInput): Job | null {
  if (!job.title || !job.company || !job.url) return null;

  const profiles = classifyJob(job);

  if (profiles.length === 0) return null;

  return {
    title: job.title.trim(),
    company: job.company.trim(),
    location: job.location ?? "Remote",
    description: job.description ?? "",
    url: job.url.trim(),
    salary: job.salary ?? null,
    category: job.category ?? null,
    employment_type: job.employment_type ?? null,
    remote: true,
    match_profiles: profiles,
    source: job.source ?? "Unknown",
  };
}

export function salaryMeetsMinimum(
  profile: CandidateProfile,
  salaryText?: string | null
): boolean {
  if (!salaryText) return true;

  const text = salaryText.toLowerCase();

  // Keep foreign currency and undisclosed salaries visible.
  if (
    /usd|eur|gbp|cad|aud|dollar|euro|pound|per hour|hourly/i.test(text)
  ) {
    return true;
  }

  const numbers = text.match(/[\d,.]+/g);

  if (!numbers?.length) return true;

  const amounts = numbers.map((value) =>
    Number(value.replace(/,/g, ""))
  );

  const highest = Math.max(...amounts);

  if (!Number.isFinite(highest)) return true;

  const monthlyAmount = /year|annual|annum/i.test(text)
    ? highest / 12
    : highest;

  const minimum = profile === "kike" ? 300000 : 2000000;

  return monthlyAmount >= minimum;
}

export function filterJobs(
  jobs: Job[],
  profile?: CandidateProfile | "both"
): Job[] {
  return jobs.filter((job) => {
    const profiles = job.match_profiles ?? [];

    if (profiles.length === 0) return false;

    if (profile && profile !== "both") {
      if (!profiles.includes(profile)) return false;

      if (!salaryMeetsMinimum(profile, job.salary)) return false;
    }

    return true;
  });
}

export function getJobMatchLabel(
  profiles: CandidateProfile[]
): "KIKE" | "JESSE" | "BOTH" {
  if (profiles.includes("kike") && profiles.includes("jesse")) {
    return "BOTH";
  }

  return profiles.includes("kike") ? "KIKE" : "JESSE";
}
