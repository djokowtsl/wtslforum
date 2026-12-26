import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { sql } from '@/lib/db';
import { validateArticleInput } from '@/lib/articleContent';
import { isDay, NewsletterError, publishNewsletter } from '@/lib/newsletters';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

async function access(context: Context) {
  const user = await getSession();
  if (!user?.isAdmin) return { response: fail('Admin access required.', 403) };
  const { id } = await context.params;
  if (!/^[1-9]\d{0,14}$/.test(id)) return { response: fail('Invalid newsletter ID.', 400) };
  return { user, id: Number(id) };
}

export async function GET(_req: Request, context: Context) {
  const a = await access(context);
  if (a.response) return a.response;
  try {
    const rows = await sql`SELECT n.id,n.number,n.subject,n.excerpt,n.body,n.cover_url,n.status,n.origin,n.notes,n.facts,n.publish_on::text AS publish_on,a.slug AS article_slug
      FROM newsletters n LEFT JOIN articles a ON a.id=n.article_id WHERE n.id=${a.id}`;
    return rows[0] ? NextResponse.json({ newsletter: rows[0] }, { headers: { 'Cache-Control': 'private, no-store' } }) : fail('Newsletter not found.', 404);
  } catch { return fail('Unable to load the newsletter.', 503); }
}

/** Saving an approved issue returns it to draft, so nobody publishes text that was not approved. */
export async function PUT(req: Request, context: Context) {
  const a = await access(context);
  if (a.response) return a.response;
  let valid;
  try {
    const text = await req.text();
    if (text.length > 350_000) throw new Error('The newsletter is too large.');
    const input = JSON.parse(text);
    valid = validateArticleInput({ title: input.subject, excerpt: input.excerpt, coverUrl: input.coverUrl, bodyDoc: input.bodyDoc, published: false });
    if (typeof input.subject !== 'string' || !input.subject.trim()) throw new Error('Add a subject line.');
  } catch (error) { return fail(error instanceof Error ? error.message : 'Invalid newsletter.', 400); }
  try {
    const rows = await sql`UPDATE newsletters SET subject=${valid.title},excerpt=${valid.excerpt},body=${valid.body},cover_url=${valid.coverUrl},
      status='draft',publish_on=NULL,approved_by=NULL,updated_at=NOW() WHERE id=${a.id} AND status<>'published' RETURNING id`;
    return rows[0] ? NextResponse.json({ id: a.id, status: 'draft' }) : fail('This newsletter is published. Edit it from the Article desk.', 409);
  } catch { return fail('Unable to save. Your text is still in the editor; please try again.', 503); }
}

export async function POST(req: Request, context: Context) {
  const a = await access(context);
  if (a.response) return a.response;
  const body = await req.json().catch(() => null);
  try {
    if (body?.action === 'approve') {
      const publishOn = body.publishOn || null;
      if (publishOn && !isDay(publishOn)) return fail('Choose a valid publish date.', 400);
      const rows = await sql`UPDATE newsletters SET status='approved',publish_on=${publishOn},approved_by=${Number(a.user.id)},updated_at=NOW() WHERE id=${a.id} AND status<>'published' RETURNING id`;
      return rows[0] ? NextResponse.json({ status: 'approved' }) : fail('Newsletter not found or already published.', 409);
    }
    if (body?.action === 'unapprove') {
      const rows = await sql`UPDATE newsletters SET status='draft',publish_on=NULL,approved_by=NULL,updated_at=NOW() WHERE id=${a.id} AND status='approved' RETURNING id`;
      return rows[0] ? NextResponse.json({ status: 'draft' }) : fail('This newsletter is not approved.', 409);
    }
    if (body?.action === 'publish') {
      const result = await publishNewsletter(a.id, Number(a.user.id), a.user.username);
      return result ? NextResponse.json({ status: 'published', slug: result.slug }) : fail('Approve the newsletter before publishing it.', 409);
    }
    return fail('Unknown action.', 400);
  } catch (error) {
    return fail(error instanceof NewsletterError ? error.message : 'That did not work. Please refresh and try again.', 503);
  }
}

export async function DELETE(_req: Request, context: Context) {
  const a = await access(context);
  if (a.response) return a.response;
  try {
    const rows = await sql`DELETE FROM newsletters WHERE id=${a.id} RETURNING id`;
    return rows[0] ? NextResponse.json({ deleted: true }) : fail('Newsletter not found.', 404);
  } catch { return fail('Unable to delete the newsletter.', 503); }
}
