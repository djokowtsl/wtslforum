import { after, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { sql } from '@/lib/db';
import { announceArticle, ensureDiscordWriterRole } from '@/lib/discord';
import { validateArticleInput } from '@/lib/articleContent';
import {
  buildMatchInterviewArticle,
  parseInterviewReplyToMatchData,
} from '@/lib/matchArticleBuilder.mjs';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSession();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  try {
    const rows = await sql`
      SELECT r.id, r.topic_id, r.body, r.created_at, t.title AS topic_title
      FROM replies r
      LEFT JOIN topics t ON t.id = r.topic_id
      WHERE r.body ILIKE '%## Post-match interview transcript%'
      ORDER BY r.created_at DESC
      LIMIT 30
    `;
    const interviews = rows
      .map((row: any) => {
        const parsed = parseInterviewReplyToMatchData(String(row.body || ''));
        if (!parsed?.match) return null;
        return {
          replyId: Number(row.id),
          topicId: Number(row.topic_id),
          topicTitle: String(row.topic_title || ''),
          createdAt: row.created_at,
          winner: parsed.match.winner,
          loser: parsed.match.loser,
          tournament: parsed.match.tournament,
          round: parsed.match.round,
          date: parsed.match.date,
          score: parsed.match.score,
          turnCount: parsed.turns.length,
        };
      })
      .filter(Boolean);
    return NextResponse.json({ interviews }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to load completed interviews.' }, { status: 503 });
  }
}

export async function POST(req: Request) {
  const user = await getSession();
  if (!user?.isAdmin) return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });

  let replyId: number;
  let publish = false;
  try {
    const body = await req.json();
    replyId = Number(body?.replyId);
    publish = body?.publish === true;
    if (!Number.isInteger(replyId) || replyId <= 0) throw new Error('A valid interview replyId is required.');
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid request.' }, { status: 400 });
  }

  try {
    const replyRows = await sql`
      SELECT id, topic_id, body FROM replies WHERE id = ${replyId} LIMIT 1
    `;
    const reply = replyRows[0];
    if (!reply) return NextResponse.json({ error: 'Interview transcript not found.' }, { status: 404 });

    const parsed = parseInterviewReplyToMatchData(String(reply.body || ''));
    if (!parsed?.match) {
      return NextResponse.json({ error: 'Could not extract verified match facts from this interview.' }, { status: 400 });
    }

    const { winner, loser, tournament, round, date, score } = parsed.match;

    const [playerRows, tournRows, statRows] = await Promise.all([
      sql`
        SELECT id, name, country, avatar_url
        FROM wtsl_players
        WHERE lower(name) IN (${winner.toLowerCase()}, ${loser.toLowerCase()})
        ORDER BY CASE WHEN tour = 'TE4' THEN 0 WHEN tour = 'TE4_(F)' THEN 1 ELSE 2 END
      `,
      sql`
        SELECT id, name, logo_url
        FROM tournaments
        WHERE lower(name) LIKE ${'%' + tournament.toLowerCase() + '%'}
        ORDER BY start_date DESC NULLS LAST
        LIMIT 1
      `,
      sql`
        SELECT record_data
        FROM screenshot_match_records
        WHERE lower(player_name) = ${winner.toLowerCase()}
          AND lower(opponent_name) = ${loser.toLowerCase()}
          AND played_on BETWEEN (${date}::date - interval '2 days') AND (${date}::date + interval '2 days')
        LIMIT 1
      `.catch(() => []),
    ]);

    const winnerPlayer = playerRows.find((p: any) => String(p.name || '').toLowerCase() === winner.toLowerCase());
    const loserPlayer = playerRows.find((p: any) => String(p.name || '').toLowerCase() === loser.toLowerCase());
    const matchedTournament = tournRows[0];
    const statRecord = statRows[0]?.record_data as Record<string, unknown> | undefined;

    const matchStats: Record<string, string | number> = {};
    if (statRecord && typeof statRecord === 'object') {
      const pctKeys = ['1st Serve %', '1st Serve Won %', '2nd Serve Won %', 'Return Points Won %', 'Break Points Won %'];
      for (const key of pctKeys) {
        const val = Number(statRecord[key]);
        if (Number.isFinite(val)) matchStats[key] = (val <= 1 ? Math.round(val * 100) : Math.round(val)) + '%';
      }
      for (const key of ['Aces', 'Double Faults', 'Winners', 'Unforced Errors']) {
        const val = statRecord[key];
        if (val !== undefined && val !== null && String(val).trim() !== '') matchStats[key] = String(val);
      }
    }

    const built = buildMatchInterviewArticle({
      winner,
      loser,
      tournament: matchedTournament?.name ? String(matchedTournament.name) : tournament,
      round,
      date,
      score,
      turns: parsed.turns,
      winnerCountry: winnerPlayer?.country ? String(winnerPlayer.country) : null,
      loserCountry: loserPlayer?.country ? String(loserPlayer.country) : null,
      winnerPlayerId: winnerPlayer?.id ?? null,
      loserPlayerId: loserPlayer?.id ?? null,
      tournamentId: matchedTournament?.id ?? null,
      matchStats,
      coverUrl: matchedTournament?.logo_url ? String(matchedTournament.logo_url) : null,
      published: publish,
    });

    const validated = validateArticleInput({
      title: built.title,
      excerpt: built.excerpt,
      titleDoc: built.titleDoc,
      bodyDoc: built.bodyDoc,
      coverUrl: built.coverUrl,
      published: built.published,
    });

    const slugBase = validated.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90) || 'match-report';
    const inserted = await sql`
      INSERT INTO articles (author_id, title, slug, excerpt, body, cover_url, published)
      VALUES (${Number(user.id)}, ${validated.title}, ${slugBase + '-' + crypto.randomUUID()}, ${validated.excerpt}, ${validated.body}, ${validated.coverUrl}, ${validated.published})
      RETURNING id, slug, title, published
    `;

    after(() => ensureDiscordWriterRole(user.discordId));
    if (validated.published) {
      await announceArticle(validated.title, String(inserted[0].slug), user.username).catch(console.error);
    }

    return NextResponse.json(
      {
        id: inserted[0].id,
        slug: inserted[0].slug,
        title: inserted[0].title,
        published: inserted[0].published,
      },
      { status: 201 },
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to generate match article.' },
      { status: 500 },
    );
  }
}
