import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/supabase';
import { fetchAllJobs } from '@/lib/jobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  const auth = request.headers.get('authorization');
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return sync();
}

export async function POST(request: Request) {
  const auth = request.headers.get('authorization');
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return sync();
}

async function sync() {
  const db = getAdminDb();
  const { data: run, error: runError } = await db.from('sync_runs').insert({}).select('id').single();
  if (runError) return NextResponse.json({ error: runError.message }, { status: 500 });
  try {
    const result = await fetchAllJobs();
    let inserted = 0, updated = 0;
    for (const job of result.jobs) {
      const { data: existing } = await db.from('jobs').select('id,found_at').eq('apply_url', job.apply_url).maybeSingle();
      const payload = { ...job, status: 'open', last_seen_at: new Date().toISOString() };
      const write = existing
        ? await db.from('jobs').update(payload).eq('id', existing.id)
        : await db.from('jobs').insert(payload);
      if (write.error) throw new Error(write.error.message);
      if (existing) updated++; else inserted++;
    }
    await db.from('sync_runs').update({ finished_at:new Date().toISOString(), source_counts:result.counts, inserted_count:inserted, updated_count:updated,
      error:result.errors.length ? result.errors.join('; ') : null }).eq('id', run.id);
    return NextResponse.json({ ok:true, scanned:result.jobs.length, inserted, updated, sourceCounts:result.counts, warnings:result.errors });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown sync error';
    await db.from('sync_runs').update({ finished_at:new Date().toISOString(), error:message }).eq('id', run.id);
    return NextResponse.json({ error:message }, { status:500 });
  }
}
