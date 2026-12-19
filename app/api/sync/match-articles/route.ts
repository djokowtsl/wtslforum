import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { announceArticle } from '@/lib/discord';
import { validateArticleInput } from '@/lib/articleContent';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const expected = process.env.WTSL_SYNC_SECRET || '';
  const provided = req.headers.get('x-wtsl-sync-secret') || '';
  if (!expected || provided !== expected) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  let article;
  try {
    const raw = await req.text();
    if (raw.length > 350000) throw new Error('Article is too large.');
    article = validateArticleInput(JSON.parse(raw));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid article payload.' }, { status: 400 });
  }

  try {
    const slugBase = article.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90) || 'match-report';
    const rows = await sql`
      INSERT INTO articles (author_id, title, slug, excerpt, body, cover_url, published)
      VALUES (NULL, ${article.title}, ${slugBase + '-' + crypto.randomUUID()}, ${article.excerpt}, ${article.body}, ${article.coverUrl}, ${article.published})
      RETURNING id, slug, title, published
    `;
    if (article.published) {
      await announceArticle(article.title, String(rows[0].slug), 'WTSL').catch(console.error);
    }
    return NextResponse.json(
      { id: rows[0].id, slug: rows[0].slug, title: rows[0].title, published: rows[0].published },
      { status: 201 },
    );
  } catch {
    return NextResponse.json({ error: 'Unable to save generated match article.' }, { status: 503 });
  }
}
