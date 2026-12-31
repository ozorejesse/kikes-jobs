# Kike's Jobs

A Next.js + Supabase remote-job catalogue designed for Vercel. The homepage shows the newest discoveries first and keeps an archive with each job's original `found_at` date.

## What it does

- Runs a scheduled job-source pull every day at **08:00 Lagos time** (07:00 UTC) using the included GitHub Actions workflow.
- Pulls from free public feeds/APIs at Remotive, Arbeitnow and Himalayas; optionally adds Adzuna Nigeria when credentials are supplied. This is automated feed discovery, not a paid ChatGPT/LLM search API.
- Conservatively includes only remote listings whose source text explicitly indicates Nigeria, Africa, worldwide/global or any-country eligibility. A remote label alone is not enough.
- Deduplicates by application URL and preserves the first-found timestamp while updating `last_seen_at`.
- Shows the latest six jobs at the top and the remaining saved catalogue below, ordered by first-found date.
- Supports two separate candidate profiles (Kike's administration/project-coordination/junior-data profile and Jesse's e-commerce/marketplace/business-analysis profile) using transparent keyword-based matching. Visitors can switch between both profiles or view the combined catalogue.
- Stores source and sync history in Supabase.

## Zero-budget architecture

The initial build uses free tiers: Vercel Hobby for hosting, Supabase Free for persistent catalogue storage, GitHub for source code and GitHub Actions for the daily trigger. The included GitHub Actions workflow runs at 07:00 UTC (08:00 Lagos time) and calls the protected Vercel sync endpoint. Add two GitHub Actions repository secrets: `KIKES_JOBS_SITE_URL` (your deployed base URL, e.g. https://your-project.vercel.app) and `KIKES_JOBS_CRON_SECRET` (the same value as Vercel's `CRON_SECRET`). No paid AI API is required. Free tiers can change, have quotas, and scheduled GitHub Actions may be delayed. The daily sync is a feed pull, not a human-quality live web search.

## Important limitations

This is an automated discovery tool, not a guarantee that every vacancy is still open or that every employer will accept every Nigerian applicant. Public job-board feeds can lag or contain stale listings. Applicants should confirm availability and work-country eligibility on the employer's application page. The app does not scrape private sites or bypass application restrictions. The daily pull is scheduled for 08:00 WAT; Vercel cron delivery can be delayed slightly by the platform.

## Deploy to Vercel

1. Create a Supabase project.
2. In Supabase SQL Editor, run `supabase/schema.sql`.
3. Create a GitHub repository and push this folder, or import it into Vercel.
4. In Vercel Project Settings → Environment Variables, add every value from `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never prefix with `NEXT_PUBLIC_`)
   - `CRON_SECRET` (long random secret)
   - Optional `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`
5. Deploy. Vercel will register the cron in `vercel.json` on supported plans.
6. To run a manual sync, send an authenticated request to `/api/cron/sync`:

```bash
curl -X POST https://YOUR-DOMAIN/api/cron/sync \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

The browser only reads public job records. All writes use the Supabase service-role key on the server.

## Local development

```bash
cp .env.example .env.local
# Fill in the Supabase values and CRON_SECRET
npm install
npm run dev
```

## Two candidate profiles

The homepage profile selector filters the shared catalogue: `kike` targets administration, legal secretarial, junior data/reporting, HR/recruitment, project coordination and executive/business support roles; `jesse` targets e-commerce, marketplace, business/data analysis, SQL, reporting, pricing, inventory and commercial operations roles. A job can match both. The job title must match a defined role family; description-only skill mentions cannot qualify unrelated vacancies. Cards are colour-coded and explicitly labelled Kike (green), Jesse (purple), or Both (blue). Kike's known NGN salary floor is ₦300,000/month; Jesse's is ₦2,000,000/month. Undisclosed and foreign-currency salaries remain visible for review. These are automated screening suggestions, not guarantees; review the original listing before applying.

## Editing the candidate profile

The current discovery logic is broad and focused on remote roles with Nigeria/Africa/worldwide eligibility. To tune job titles, edit source query parameters in `lib/jobs.ts` (especially the Adzuna query) and the client category filters in `app/page.tsx`. For a more advanced matching layer, add an explicit relevance score and role keywords before saving records.


### Separate salary floor

The `kike` profile applies a minimum salary floor of ₦2,000,000 per month when a listing clearly states compensation in Nigerian naira. Explicitly lower NGN salaries are not tagged as a match for `kike`. The Jesse profile is unaffected. Listings with undisclosed salary or a salary in another currency are retained because the free feeds do not provide a reliable FX-normalized comparison; check those listings manually. The database migration adds `min_salary_ngn_monthly` and can be re-run safely.
