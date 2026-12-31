export type JobCandidate = {
  source: string; source_id?: string; title: string; company: string;
  location?: string; remote_type: string; nigeria_eligibility: string;
  description?: string; salary?: string; min_salary_ngn_monthly?: number | null; category?: string; apply_url: string;
  posted_at?: string; raw: unknown; match_profiles?: string[];
};

const clean = (v: unknown) => typeof v === 'string' ? v.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() : '';
const asDate = (v: unknown) => { const d = new Date(String(v ?? '')); return Number.isNaN(d.getTime()) ? undefined : d.toISOString(); };

// Be deliberately conservative: remote by itself does not mean a Nigerian resident
// can work there. We only ingest listings whose source text explicitly says Nigeria,
// Africa, worldwide/global/anywhere, or all countries are accepted.
function nigeriaAllowed(text: string): string | null {
  const s = text.toLowerCase();
  if (/\b(not eligible|ineligible|cannot work|not available|excluding|except)\b.{0,45}\b(nigeria|africa)\b/.test(s) || /\b(nigeria|africa)\b.{0,45}\b(not eligible|ineligible|not available|excluded)\b/.test(s)) return null;
  if (/\b(nigeria|nigerian applicants|based in nigeria)\b/.test(s)) return 'Nigeria explicitly listed';
  if (/\b(africa|african countries|sub-saharan africa)\b/.test(s)) return 'Africa explicitly listed';
  if (/\b(worldwide|anywhere in the world|work from anywhere|global remote|globally remote|all countries|any country)\b/.test(s)) return 'Worldwide eligibility stated';
  return null;
}
function isRemote(text: string) { return /\b(remote|work from home|distributed|anywhere)\b/i.test(text); }
function isRelevant(title: string, category: string, description: string) {
  const t = `${title} ${category}`.toLowerCase();
  return /data analyst|reporting analyst|business intelligence|\bbi analyst\b|data operations|\bmis\b|catalog|e.?commerce|operations|administrator|administrative|human resources|\bhr\b|recruit|project coordinat|executive assistant|virtual assistant|business support|research assistant|office manager|program coordinat/.test(t)
    || /excel|power bi|tableau|sql|calendar management|employee onboarding|recruitment coordination|project coordination|administrative support/.test(description.toLowerCase());
}

// Two independent candidate profiles share one public catalogue. A listing can
// match either or both profiles; profile matching is keyword-based and should
// be treated as a shortlist signal, not a hiring/eligibility guarantee.
function matchedProfiles(title: string, category: string, description: string): string[] {
  const text = `${title} ${category} ${description}`.toLowerCase();
  const userTerms = /business analyst|data analyst|e.?commerce|marketplace|amazon|ebay|walmart|revenue operations|sales operations|pricing|margin|inventory|postgres|sql|tableau|excel|business operations|reporting analyst/;
  const girlfriendTerms = /data analyst|reporting analyst|business intelligence|\bbi analyst\b|data operations|\bmis\b|catalog|e.?commerce|operations|administrator|administrative|human resources|\bhr\b|recruit|project coordinat|executive assistant|virtual assistant|business support|research assistant|secretar|office manager|program coordinat|excel|power bi|tableau|sql/;
  const matches: string[] = [];
  if (userTerms.test(text)) matches.push('you');
  if (girlfriendTerms.test(text)) matches.push('girlfriend');
  return matches;
}


// Convert only clearly identified NGN salaries. Unknown currencies or undisclosed
// salaries remain unclassified rather than being incorrectly rejected. For ranges,
// use the lower bound; annual figures are normalized to a monthly amount.
export const USER_MIN_MONTHLY_NGN = 2_000_000;
function minimumNgnMonthly(salary: string): number | null {
  if (!salary || !/(₦|\bNGN\b|\bnaira\b)/i.test(salary)) return null;
  const annual = /\b(per\s*year|annually|annual|yearly|p\.?a\.?)\b/i.test(salary);
  const monthly = /\b(per\s*month|monthly|\/\s*mo(?:nth)?|p\.?m\.?)\b/i.test(salary);
  const nums = [...salary.matchAll(/(\d+(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(k|m)?/gi)]
    .map(m => Number(m[1].replace(/,/g, '')) * (m[2]?.toLowerCase() === 'k' ? 1_000 : m[2]?.toLowerCase() === 'm' ? 1_000_000 : 1))
    .filter(n => Number.isFinite(n) && n > 0);
  if (!nums.length) return null;
  const lowest = Math.min(...nums);
  if (annual) return lowest / 12;
  if (monthly) return lowest;
  // Bare NGN figures are treated as monthly only when clearly labelled as a range
  // or when the amount is large enough to be a plausible monthly salary.
  return lowest >= 100_000 ? lowest : null;
}

function validUrl(v: string) { try { const u = new URL(v); return u.protocol === 'https:' || u.protocol === 'http:'; } catch { return false; } }
function makeJob(x: Omit<JobCandidate,'nigeria_eligibility'> & {eligibilityText:string}): JobCandidate | null {
  const eligibility = nigeriaAllowed(x.eligibilityText);
  if (!eligibility || !isRemote(`${x.remote_type} ${x.location ?? ''} ${x.eligibilityText}`) || !isRelevant(x.title, x.category ?? '', x.description ?? '') || !x.title || !x.company || !validUrl(x.apply_url)) return null;
  const { eligibilityText: _eligibilityText, ...job } = x;
  const min_salary_ngn_monthly = minimumNgnMonthly(job.salary ?? '');
  const profiles = matchedProfiles(job.title, job.category ?? '', job.description ?? '');
  // The user's ₦2m/month floor is independent of the girlfriend's criteria.
  if (min_salary_ngn_monthly !== null && min_salary_ngn_monthly < USER_MIN_MONTHLY_NGN) {
    return { ...job, nigeria_eligibility: eligibility, min_salary_ngn_monthly, match_profiles: profiles.filter(p => p !== 'you') };
  }
  return { ...job, nigeria_eligibility: eligibility, min_salary_ngn_monthly, match_profiles: profiles };
}

async function json(url: string) {
  const r = await fetch(url, { headers: { 'User-Agent': "KikesJobs/1.0 (remote job catalogue)" }, next: { revalidate: 0 } });
  if (!r.ok) throw new Error(`${new URL(url).hostname} returned ${r.status}`);
  return r.json();
}

export async function fetchRemotive(): Promise<JobCandidate[]> {
  const data = await json('https://remotive.com/api/remote-jobs?limit=200');
  return (data.jobs ?? []).map((j: any) => {
    const description = clean(j.description);
    const location = clean(j.candidate_required_location || '');
    const eligibilityText = `${location} ${description}`;
    return makeJob({ source:'Remotive', source_id:String(j.id), title:clean(j.title), company:clean(j.company_name), location,
      remote_type:'Remote', description, salary:clean(j.salary), category:clean(j.category), apply_url:j.url,
      posted_at:asDate(j.publication_date), raw:j, eligibilityText });
  }).filter(Boolean) as JobCandidate[];
}

export async function fetchArbeitnow(): Promise<JobCandidate[]> {
  const data = await json('https://www.arbeitnow.com/api/job-board-api');
  return (data.data ?? []).map((j: any) => {
    const description = clean(j.description);
    const location = clean(j.location);
    const eligibilityText = `${location} ${description}`;
    return makeJob({ source:'Arbeitnow', source_id:String(j.slug || j.url), title:clean(j.title), company:clean(j.company_name), location,
      remote_type:j.remote ? 'Remote' : 'Unclear', description, salary:'', category:clean(j.tags?.join(', ')), apply_url:j.url,
      posted_at:asDate(j.created_at), raw:j, eligibilityText });
  }).filter(Boolean) as JobCandidate[];
}

export async function fetchHimalayas(): Promise<JobCandidate[]> {
  const data = await json('https://himalayas.app/jobs/api?limit=200');
  const rows = Array.isArray(data) ? data : (data.jobs ?? []);
  return rows.map((j: any) => {
    const description = clean(j.description || j.excerpt || '');
    const location = clean([j.location, j.locationRestrictions, j.countries].flat().filter(Boolean).join(', '));
    const eligibilityText = `${location} ${description}`;
    return makeJob({ source:'Himalayas', source_id:String(j.id || j.slug || j.applicationLink), title:clean(j.title), company:clean(j.companyName || j.company), location,
      remote_type:'Remote', description, salary:clean(j.salary || ''), category:clean(j.categories?.join(', ')), apply_url:j.applicationLink || j.url,
      posted_at:asDate(j.pubDate || j.publishedAt), raw:j, eligibilityText });
  }).filter(Boolean) as JobCandidate[];
}

export async function fetchAdzunaNigeria(): Promise<JobCandidate[]> {
  const id = process.env.ADZUNA_APP_ID, key = process.env.ADZUNA_APP_KEY;
  if (!id || !key) return [];
  const url = `https://api.adzuna.com/v1/api/jobs/ng/search/1?app_id=${encodeURIComponent(id)}&app_key=${encodeURIComponent(key)}&results_per_page=100&what=remote%20data%20analyst%20administrator%20operations%20coordinator`;
  const data = await json(url);
  return (data.results ?? []).map((j: any) => {
    const description = clean(j.description);
    const location = clean(j.location?.display_name || 'Nigeria');
    const eligibilityText = `${location} ${description}`;
    return makeJob({ source:'Adzuna Nigeria', source_id:String(j.id), title:clean(j.title), company:clean(j.company?.display_name || 'Undisclosed'), location,
      remote_type:/remote/i.test(`${j.title} ${description}`) ? 'Remote' : 'Unclear', description,
      salary:j.salary_min && j.salary_max ? `${j.salary_min}–${j.salary_max} ${j.salary_currency_code || ''}` : '',
      category:clean(j.category?.label), apply_url:j.redirect_url, posted_at:asDate(j.created), raw:j, eligibilityText });
  }).filter(Boolean) as JobCandidate[];
}

export async function fetchAllJobs() {
  const sources = [ ['Remotive', fetchRemotive], ['Arbeitnow', fetchArbeitnow], ['Himalayas', fetchHimalayas], ['Adzuna Nigeria', fetchAdzunaNigeria] ] as const;
  const settled = await Promise.allSettled(sources.map(([,fn]) => fn()));
  const jobs: JobCandidate[] = [];
  const errors: string[] = [];
  const counts: Record<string, number> = {};
  settled.forEach((result, i) => {
    const name = sources[i][0];
    if (result.status === 'fulfilled') { counts[name] = result.value.length; jobs.push(...result.value); }
    else { counts[name] = 0; errors.push(`${name}: ${result.reason instanceof Error ? result.reason.message : 'source error'}`); }
  });
  const unique = new Map<string, JobCandidate>();
  for (const job of jobs) unique.set(job.apply_url.replace(/\/$/, '').toLowerCase(), job);
  return { jobs:[...unique.values()], counts, errors };
}
