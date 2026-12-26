import { sql, transaction } from './db';
import { announceArticle } from './discord';
import { readArticleContent, validateArticleInput } from './articleContent';
import { linkMentions, markdownToDoc, unsupportedNumbers } from './newsletterContent';
import { buildFactSheet, parseMatchExport, type NewsletterEvent, type NewsletterMatch, type NewsletterRanking } from './newsletterFacts';
import { NEWSLETTER_CLOSING, NEWSLETTER_CONTACT, NEWSLETTER_INSTRUCTIONS, NEWSLETTER_STYLE_SAMPLE } from './newsletterVoice';
import { fetchWTSLTournaments, type TourCode } from './wtsl';

const EXPORT_URL = 'https://www.playwtsl.com/files/download/excel_download.php?download=match_results&game=4&tour=';
const TOURS: { code: TourCode; export: string; label: string }[] = [
  { code: 'TE4', export: 'TE4', label: 'ATP' },
  { code: 'TE4_(F)', export: 'TE4 (F)', label: 'WTA' },
  { code: 'TE4_CD', export: 'TE4_CD', label: 'Competitive Doubles' },
  { code: 'TE4_P', export: 'TE4_P', label: 'Created Characters' },
];
/** Issue 5 was sent by email on this date, before issues were kept in the Forum. */
const LAST_EMAILED = { number: 5, sentOn: '2026-08-30' };

export class NewsletterError extends Error {}
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
export const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

export async function nextIssue(): Promise<{ number: number; from: string; to: string }> {
  const rows = await sql`SELECT MAX(number) AS number, MAX(period_end)::text AS period_end FROM newsletters`;
  return {
    number: Math.max(LAST_EMAILED.number, Number(rows[0]?.number) || 0) + 1,
    from: rows[0]?.period_end || LAST_EMAILED.sentOn,
    to: today(),
  };
}

async function gather(from: string, to: string) {
  // The site lists one season per page, and next season's sign-ups open in December.
  const first = Number(from.slice(0, 4));
  const last = Number(to.slice(0, 4)) + (to.slice(5, 7) === '12' ? 1 : 0);
  const years = Array.from({ length: last - first + 1 }, (_, index) => String(first + index));
  const perTour = await Promise.all(TOURS.map(async (tour) => {
    const [csv, ...seasons] = await Promise.all([
      fetch(EXPORT_URL + encodeURIComponent(tour.export), {
        headers: { 'user-agent': 'WTSL-Community-Forum/1.0' }, cache: 'no-store', signal: AbortSignal.timeout(45_000),
      }).then((response) => {
        if (!response.ok) throw new NewsletterError(`WTSL results export failed for ${tour.label} (HTTP ${response.status}).`);
        return response.text();
      }),
      ...years.map((year) => fetchWTSLTournaments(tour.code, year)),
    ]);
    return {
      matches: parseMatchExport(csv, tour.label),
      events: seasons.flat().map((event): NewsletterEvent => ({
        tour: tour.label, name: event.name, category: event.category, status: event.status,
        startDate: event.startDate, champion: event.champion, url: event.officialUrl.replace(/&amp;/g, '&'),
      })),
    };
  }));
  const matches: NewsletterMatch[] = perTour.flatMap((item) => item.matches);
  const events = perTour.flatMap((item) => item.events);
  if (!matches.length || !events.length) throw new NewsletterError('WTSL returned no results, so no draft was written.');
  const players = await sql`SELECT tour,name,rank,official_url FROM wtsl_players ORDER BY rank NULLS LAST`;
  const rankings = players.map((row): NewsletterRanking => ({
    tour: TOURS.find((tour) => tour.code === row.tour)?.label ?? String(row.tour), rank: row.rank, name: String(row.name), url: String(row.official_url),
  }));
  return { matches, events, rankings };
}

async function write(facts: string, notes: string, yearReview: boolean) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new NewsletterError('OPENAI_API_KEY is not set in Vercel, so drafts cannot be generated.');
  const text = { type: 'string' };
  let response: Response;
  try {
    response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.NEWSLETTER_MODEL || 'gpt-6.1-sol',
        store: false,
        instructions: NEWSLETTER_INSTRUCTIONS,
        input: [
          `TYPE: ${yearReview ? 'Year in review, 700 to 1000 words' : 'Regular issue, 450 to 700 words'}`,
          `STYLE SAMPLE (tone only, its facts are old)\n${NEWSLETTER_STYLE_SAMPLE}`,
          `FACT SHEET\n${facts}`,
          `STAFF NOTES\n${notes || 'None.'}`,
        ].join('\n\n---\n\n'),
        text: { format: { type: 'json_schema', name: 'newsletter', strict: true, schema: {
          type: 'object', additionalProperties: false, required: ['excerpt', 'markdown', 'checks'],
          properties: { excerpt: text, markdown: text, checks: { type: 'array', items: text } },
        } } },
      }),
      signal: AbortSignal.timeout(200_000),
      cache: 'no-store',
    });
  } catch { throw new NewsletterError('The AI writer did not answer in time. Please try again.'); }
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new NewsletterError(`The AI writer refused the request: ${payload?.error?.message || `HTTP ${response.status}`}`);
  const output = (payload?.output ?? []).flatMap((item: any) => item.content ?? []).find((item: any) => item.type === 'output_text')?.text;
  try {
    const draft = JSON.parse(output);
    if (typeof draft.markdown !== 'string' || !draft.markdown.trim()) throw new Error();
    return { excerpt: String(draft.excerpt ?? ''), markdown: draft.markdown, checks: Array.isArray(draft.checks) ? draft.checks.map(String) : [] };
  } catch { throw new NewsletterError('The AI writer returned an incomplete draft. Please try again.'); }
}

const monthLabel = (day: string) => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(day));

type CreateInput = {
  origin: 'ai' | 'manual' | 'scheduled'; userId: number | null; from: string; to: string;
  notes?: string; yearReview?: boolean; markdown?: string; scheduleKey?: string;
};

/** Always creates a private draft. Nothing here publishes or sends. */
export async function createNewsletter(input: CreateInput): Promise<number> {
  const { number } = await nextIssue();
  const notes = (input.notes ?? '').trim();
  let excerpt = '';
  let facts = '';
  let bodyDoc = markdownToDoc(input.markdown ?? '');
  if (input.origin !== 'manual') {
    const source = await gather(input.from, input.to);
    facts = buildFactSheet({ ...source, from: input.from, to: input.to, yearReview: Boolean(input.yearReview) });
    const draft = await write(facts, notes, Boolean(input.yearReview));
    excerpt = draft.excerpt.slice(0, 1000);
    const targets = [
      ...source.rankings.filter((row) => draft.markdown.includes(row.name)),
      // Upcoming first, so "United Cup" links to the one people can still enter.
      ...source.events.filter((event) => event.status === 'upcoming' || event.status === 'ongoing'),
      ...source.events.filter((event) => event.startDate?.slice(0, 4) === input.to.slice(0, 4) && event.status === 'completed'),
    ];
    bodyDoc = linkMentions(markdownToDoc(`${draft.markdown}\n\n${NEWSLETTER_CLOSING}`), targets);
    const unknown = unsupportedNumbers(draft.markdown, `${facts}\n${notes}`);
    const checks = [...draft.checks, ...(unknown.length ? [`These numbers are in the draft but not in the sources: ${unknown.join(', ')}`] : [])];
    if (checks.length) facts = `CHECK BEFORE APPROVING\n${checks.map((item) => `- ${item}`).join('\n')}\n\n${facts}`;
  }
  const subject = `WTSL Newsletter ${number} - ${monthLabel(input.to)}`;
  const valid = validateArticleInput({ title: subject, excerpt, bodyDoc });
  const rows = await sql`INSERT INTO newsletters (number,subject,excerpt,body,origin,period_start,period_end,notes,facts,schedule_key,created_by)
    VALUES (${number},${subject},${valid.excerpt},${valid.body},${input.origin},${input.from},${input.to},${notes},${facts},${input.scheduleKey ?? null},${input.userId})
    ON CONFLICT (schedule_key) DO NOTHING RETURNING id`;
  return Number(rows[0]?.id ?? 0);
}

/** Copies an approved issue into the Forum's articles and announces it. The status guard makes a double click harmless. */
export async function publishNewsletter(id: number, userId: number | null, author: string): Promise<{ slug: string } | null> {
  const rows = await sql`SELECT * FROM newsletters WHERE id=${id} AND status='approved'`;
  const issue = rows[0];
  if (!issue) return null;
  const content = readArticleContent(issue.body);
  if (!content) throw new NewsletterError('This newsletter could not be read.');
  const article = validateArticleInput({
    title: issue.subject, excerpt: issue.excerpt, coverUrl: issue.cover_url, published: true,
    bodyDoc: { ...content.bodyDoc, content: [...content.bodyDoc.content, ...markdownToDoc(NEWSLETTER_CONTACT).content] },
  });
  const slug = `${article.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90)}-${crypto.randomUUID()}`;
  const [published] = await transaction((query) => [query`WITH claimed AS (
      UPDATE newsletters SET status='published',published_at=NOW(),updated_at=NOW() WHERE id=${id} AND status='approved' RETURNING id
    ) INSERT INTO articles(author_id,title,slug,excerpt,body,cover_url,published)
      SELECT ${userId ?? issue.approved_by},${article.title},${slug},${article.excerpt},${article.body},${article.coverUrl},TRUE FROM claimed RETURNING id`,
    query`UPDATE newsletters SET article_id=(SELECT id FROM articles WHERE slug=${slug}) WHERE id=${id} AND article_id IS NULL AND status='published'`,
  ]);
  if (!published?.[0]) return null;
  await announceArticle(article.title, slug, author).catch(console.error);
  return { slug };
}

/** Daily job: publish approved issues that are due, then write this month's automatic draft if it is due. */
export async function runNewsletterSchedule() {
  const day = today();
  const due = await sql`SELECT id FROM newsletters WHERE status='approved' AND publish_on IS NOT NULL AND publish_on <= ${day}::date ORDER BY number`;
  let published = 0;
  for (const row of due) if (await publishNewsletter(Number(row.id), null, 'WTSL')) published += 1;

  const settings = await sql`SELECT auto_day FROM newsletter_settings WHERE id=1`;
  const autoDay = Number(settings[0]?.auto_day) || null;
  const scheduleKey = day.slice(0, 7);
  let drafted = false;
  // ">=" rather than "===" so a missed or failed day is retried on the next run.
  if (autoDay && Number(day.slice(8)) >= autoDay) {
    const existing = await sql`SELECT id FROM newsletters WHERE schedule_key=${scheduleKey} OR (period_end >= ${`${scheduleKey}-01`}::date) LIMIT 1`;
    if (!existing[0]) {
      const issue = await nextIssue();
      drafted = Boolean(await createNewsletter({ origin: 'scheduled', userId: null, from: issue.from, to: issue.to, yearReview: scheduleKey.endsWith('-12'), scheduleKey }));
    }
  }
  return { published, drafted };
}
