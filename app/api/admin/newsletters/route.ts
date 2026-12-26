import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { sql } from '@/lib/db';
import { createNewsletter, isDay, NewsletterError, nextIssue } from '@/lib/newsletters';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
const denied = () => NextResponse.json({ error: 'Admin access required.' }, { status: 403 });

export async function GET() {
  const user = await getSession();
  if (!user?.isAdmin) return denied();
  try {
    const [newsletters, settings, next] = await Promise.all([
      sql`SELECT id,number,subject,status,origin,publish_on::text AS publish_on,published_at,created_at FROM newsletters ORDER BY number DESC,id DESC`,
      sql`SELECT auto_day FROM newsletter_settings WHERE id=1`,
      nextIssue(),
    ]);
    return NextResponse.json({ newsletters, autoDay: settings[0]?.auto_day ?? null, next }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch { return NextResponse.json({ error: 'Unable to load newsletters. Has the newsletters migration been run?' }, { status: 503 }); }
}

export async function POST(req: Request) {
  const user = await getSession();
  if (!user?.isAdmin) return denied();
  const body = await req.json().catch(() => null);
  const markdown = typeof body?.markdown === 'string' ? body.markdown : '';
  const notes = typeof body?.notes === 'string' ? body.notes : '';
  const manual = body?.mode === 'text';
  if (!body || !isDay(body.from) || !isDay(body.to) || body.from > body.to) return NextResponse.json({ error: 'Choose a valid start and end date.' }, { status: 400 });
  if (notes.length > 30_000 || markdown.length > 60_000) return NextResponse.json({ error: 'That text is too long.' }, { status: 400 });
  if (manual && !markdown.trim()) return NextResponse.json({ error: 'Paste the newsletter text first.' }, { status: 400 });
  try {
    const id = await createNewsletter({ origin: manual ? 'manual' : 'ai', userId: Number(user.id), from: body.from, to: body.to, notes, yearReview: body.yearReview === true, markdown });
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    if (error instanceof NewsletterError) return NextResponse.json({ error: error.message }, { status: 502 });
    console.error('[newsletter]', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Unable to create the newsletter. Your notes are still here; please try again.' }, { status: 503 });
  }
}

export async function PATCH(req: Request) {
  const user = await getSession();
  if (!user?.isAdmin) return denied();
  const autoDay = (await req.json().catch(() => null))?.autoDay;
  if (autoDay !== null && !(Number.isInteger(autoDay) && autoDay >= 1 && autoDay <= 28)) return NextResponse.json({ error: 'Choose a day from 1 to 28.' }, { status: 400 });
  try {
    await sql`INSERT INTO newsletter_settings (id,auto_day) VALUES (1,${autoDay}) ON CONFLICT (id) DO UPDATE SET auto_day=EXCLUDED.auto_day,updated_at=NOW()`;
    return NextResponse.json({ autoDay });
  } catch { return NextResponse.json({ error: 'Unable to save the schedule.' }, { status: 503 }); }
}
