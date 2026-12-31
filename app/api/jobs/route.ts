import { NextResponse } from 'next/server';
import { getPublicDb } from '@/lib/supabase';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();
    const category = searchParams.get('category') || 'All';
    const profile = searchParams.get('profile') || 'both';
    const db = getPublicDb();
    let query = db.from('jobs').select('id,title,company,location,remote_type,nigeria_eligibility,description,salary,category,apply_url,posted_at,found_at,source,status,match_profiles,min_salary_ngn_monthly')
      .eq('status','open').order('found_at',{ascending:false}).limit(1000);
    if (category !== 'All') query = query.ilike('category', `%${category}%`);
    if (profile === 'you') {
      query = query.contains('match_profiles', ['you']).or(`min_salary_ngn_monthly.is.null,min_salary_ngn_monthly.gte.2000000`);
    } else if (profile === 'girlfriend') {
      query = query.contains('match_profiles', ['girlfriend']);
    } else {
      // Keep girlfriend matches even when their salary is below the user's separate floor.
      query = query.or(`match_profiles.cs.{girlfriend},and(match_profiles.cs.{you},or(min_salary_ngn_monthly.is.null,min_salary_ngn_monthly.gte.2000000))`);
    }
    if (q) query = query.or(`title.ilike.%${q}%,company.ilike.%${q}%,description.ilike.%${q}%`);
    const { data, error } = await query;
    if (error) throw error;
    const { data: latest } = await db.from('sync_runs').select('finished_at,inserted_count,updated_count,error').order('started_at',{ascending:false}).limit(1).maybeSingle();
    return NextResponse.json({ jobs:data || [], latestSync:latest || null });
  } catch (e) {
    return NextResponse.json({ error:e instanceof Error ? e.message : 'Unable to load jobs' }, { status:500 });
  }
}
