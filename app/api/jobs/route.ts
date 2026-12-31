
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

    let query = db
      .from('jobs')
      .select(
        'id,title,company,location,remote_type,nigeria_eligibility,description,salary,category,apply_url,posted_at,found_at,source,status,match_profiles,min_salary_ngn_monthly'
      )
      .eq('status', 'open')
      .order('found_at', { ascending: false })
      .limit(1000);

    if (category !== 'All') {
      query = query.ilike('category', `%${category}%`);
    }

    if (profile === 'you') {
      query = query
        .contains('match_profiles', ['you'])
        .or(
          'min_salary_ngn_monthly.is.null,min_salary_ngn_monthly.gte.2000000'
        );
    } else if (profile === 'girlfriend') {
      query = query.contains('match_profiles', ['girlfriend']);
    } else {
      query = query.or(
        'match_profiles.cs.{girlfriend},and(match_profiles.cs.{you},or(min_salary_ngn_monthly.is.null,min_salary_ngn_monthly.gte.2000000))'
      );
    }

    if (q) {
      query = query.or(
        `title.ilike.%${q}%,company.ilike.%${q}%,description.ilike.%${q}%`
      );
    }

    const { data, error } = await query;

    if (error) {
      console.error('Supabase jobs query failed:', error);

      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          details: error.details,
          hint: error.hint
        },
        { status: 500 }
      );
    }

    const { data: latest, error: syncError } = await db
      .from('sync_runs')
      .select('finished_at,inserted_count,updated_count,error')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (syncError) {
      console.error('Supabase sync_runs query failed:', syncError);

      return NextResponse.json(
        {
          error: syncError.message,
          code: syncError.code,
          details: syncError.details,
          hint: syncError.hint
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      jobs: data || [],
      latestSync: latest || null
    });

  } catch (e: unknown) {
    console.error('Jobs API unexpected error:', e);

    const error = e as {
      message?: string;
      code?: string;
      details?: string;
      hint?: string;
    };

    return NextResponse.json(
      {
        error: error?.message || 'Unable to load jobs',
        code: error?.code || null,
        details: error?.details || null,
        hint: error?.hint || null
      },
      { status: 500 }
    );
  }
}
