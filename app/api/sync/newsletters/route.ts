import { NextRequest, NextResponse } from 'next/server';
import { runNewsletterSchedule } from '@/lib/newsletters';
import { isWtslSyncAuthorized } from '@/lib/wtslSyncAuth';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  if (!isWtslSyncAuthorized(req.headers)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try { return NextResponse.json({ ok: true, ...(await runNewsletterSchedule()) }); }
  catch (error) { return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : 'Newsletter schedule failed' }, { status: 500 }); }
}
