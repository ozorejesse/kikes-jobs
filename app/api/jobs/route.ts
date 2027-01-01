
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Profile = "kike" | "jesse" | "both";

type Job = {
  id: string;
  title: string;
  company: string;
  location: string | null;
  description: string | null;
  url: string;
  salary: string | null;
  category: string | null;
  employment_type: string | null;
  source: string | null;
  remote: boolean;
  match_profiles: string[] | null;
  found_at: string | null;
  last_seen_at: string | null;
};

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Supabase server environment variables are missing.");
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function salaryMeetsMinimum(
  profile: "kike" | "jesse",
  salary: string | null
): boolean {
  // Undisclosed salaries remain visible.
  if (!salary || !salary.trim()) return true;

  const value = salary.toLowerCase();

  // Keep foreign currency salaries visible for manual assessment.
  if (/\b(usd|eur|gbp|cad|aud|dollar|euro|pound)\b/i.test(value)) {
    return true;
  }

  const numbers = value.match(/[\d,.]+/g);

  if (!numbers?.length) return true;

  const amounts = numbers.map((item) =>
    Number(item.replace(/,/g, ""))
  );

  const highest = Math.max(...amounts);

  if (!Number.isFinite(highest)) return true;

  const monthly =
    /\b(year|annual|annum|per year|yearly)\b/i.test(value)
      ? highest / 12
      : highest;

  const minimum = profile === "kike" ? 300000 : 2000000;

  return monthly >= minimum;
}

function validProfiles(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value.filter(
    (profile): profile is string =>
      profile === "kike" || profile === "jesse"
  );
}

export async function GET(request: NextRequest) {
  try {
    const selected = request.nextUrl.searchParams.get("profile") || "both";

    if (!["both", "kike", "jesse"].includes(selected)) {
      return NextResponse.json(
        { error: "Invalid profile. Use both, kike or jesse." },
        { status: 400 }
      );
    }

    const supabase = getSupabase();

    let query = supabase
      .from("jobs")
      .select(
        [
          "id",
          "title",
          "company",
          "location",
          "description",
          "url",
          "salary",
          "category",
          "employment_type",
          "source",
          "remote",
          "match_profiles",
          "found_at",
          "last_seen_at",
        ].join(",")
      )
      .order("found_at", { ascending: false })
      .limit(300);

    if (selected === "kike") {
      query = query.contains("match_profiles", ["kike"]);
    } else if (selected === "jesse") {
      query = query.contains("match_profiles", ["jesse"]);
    } else {
      query = query.overlaps("match_profiles", ["kike", "jesse"]);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Supabase jobs query failed:", error.message);

      return NextResponse.json(
        { error: "Unable to load jobs." },
        { status: 500 }
      );
    }

    const jobs = ((data ?? []) as Job[])
      .filter((job) => {
        const profiles = validProfiles(job.match_profiles);

        if (profiles.length === 0) return false;

        if (selected === "kike") {
          return profiles.includes("kike") &&
            salaryMeetsMinimum("kike", job.salary);
        }

        if (selected === "jesse") {
          return profiles.includes("jesse") &&
            salaryMeetsMinimum("jesse", job.salary);
        }

        return (
          (profiles.includes("kike") &&
            salaryMeetsMinimum("kike", job.salary)) ||
          (profiles.includes("jesse") &&
            salaryMeetsMinimum("jesse", job.salary))
        );
      })
      .map((job) => ({
        ...job,
        match_profiles: validProfiles(job.match_profiles),
      }));

    const { data: latestSync, error: syncError } = await supabase
      .from("sync_runs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (syncError) {
      console.error("Unable to load sync status:", syncError.message);
    }

    return NextResponse.json(
      {
        jobs,
        latestSync: latestSync ?? null,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Jobs API error:", error);

    return NextResponse.json(
      { error: "Unable to load jobs." },
      { status: 500 }
    );
  }
}
