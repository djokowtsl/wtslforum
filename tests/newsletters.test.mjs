import assert from 'node:assert/strict';
import test from 'node:test';
import { validateArticleDoc } from '../lib/articleContent.ts';
import { docToDiscord, docToEmailHtml, linkMentions, markdownToDoc, splitForDiscord, unsupportedNumbers } from '../lib/newsletterContent.ts';
import { buildFactSheet, finalsBetween, parseMatchExport, wasPlayed, yearSummary } from '../lib/newsletterFacts.ts';

const csv = `Game,Tour,"Player 1","Player 2",Competition,Result,Date,Tournament,Round
Tennis Elbow 4,Tennis Elbow 4 (ATP Characters),sid,"Mel, K",Singles,7-6 5-2 ret.,24.12.2026,Tennis Elbow 4 (ATP Characters) Exho 1,Final
Tennis Elbow 4,Tennis Elbow 4 (ATP Characters),"Mel, K",sid,Singles,,07.12.2026,Tennis Elbow 4 (ATP Characters) Exho 1,Final
Tennis Elbow 4,Tennis Elbow 4 (ATP Characters),gifu,Madferit,Singles,6-3 6-4 1-6 6-2,12.09.2026,Tennis Elbow 4 (ATP Characters) US Open,Final
Tennis Elbow 4,Tennis Elbow 4 (ATP Characters),gifu,Newbie,Singles,Walkover,02.09.2026,Tennis Elbow 4 (ATP Characters) US Open,Round 1
Tennis Elbow 4,Tennis Elbow 4 (ATP Characters),gifu,sid,Singles,6-1 6-1,02.09.2025,Tennis Elbow 4 (ATP Characters) US Open,Round 1
`;
const event = (name, status, startDate, champion = null) => ({ tour: 'ATP', name, category: 'Grand Slam', status, startDate, champion, url: 'https://www.playwtsl.com/x' });
const events = [event('US Open', 'completed', '2026-08-30', 'gifu'), event('Exho 1', 'ongoing', '2026-12-08'), event('Brisbane', 'upcoming', '2027-01-04')];
const matches = parseMatchExport(csv, 'ATP');

test('export parsing keeps winners first and separates played matches from walkovers', () => {
  assert.equal(matches.length, 5);
  assert.deepEqual([matches[0].loser, matches[0].tournament, matches[0].date], ['Mel, K', 'Exho 1', '2026-12-24']);
  assert.throws(() => parseMatchExport('A,B\n1,2', 'ATP'), /changed format/);
  assert.deepEqual(['Walkover', 'Coin Toss (4-5)', 'BCT', '', '0-0', '6-0 6-0', '3-0'].map(wasPlayed), [false, false, false, false, false, true, true]);
});
test('unfinished events never count as titles and year totals ignore walkovers', () => {
  assert.deepEqual(finalsBetween(matches, events, '2026-08-30', '2026-12-31').map((f) => f.tournament), ['US Open']);
  const year = yearSummary(matches, events, 'ATP', 2026, '2026-12-31');
  assert.deepEqual([year.matches, year.players, year.newPlayers, year.events, year.champions], [2, 4, 2, 1, 1]);
  const sheet = buildFactSheet({ matches, events, rankings: [], from: '2026-08-30', to: '2026-12-26', yearReview: true });
  assert.match(sheet, /gifu d\. Madferit \| 6-3 6-4 1-6 6-2/);
  assert.match(sheet, /Brisbane .* starts 2027-01-04/);
});
test('markdown becomes a valid article document and links only the first mention', () => {
  const doc = linkMentions(markdownToDoc('## gifu wins\n\ngifu beat **gifu_2** and gifu. See [rules](https://e.test/a_(b)).\n\n- one\n- two'), [{ name: 'gifu', url: 'https://e.test/p?a=1&b=2' }]);
  assert.doesNotThrow(() => validateArticleDoc(doc));
  const html = docToEmailHtml(doc);
  assert.equal(html.match(/p\?a=1&amp;b=2/g).length, 1);
  assert.match(html, /href="https:\/\/e\.test\/a_\(b\)"/);
  assert.match(html, /<li[^>]*>one<\/li>/);
});
test('email output escapes markup and drops unsafe links', () => {
  const html = docToEmailHtml({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '<script>x</script>', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] }] });
  assert.doesNotMatch(html, /<script|javascript:/);
});
test('Discord copies escape names, suppress embeds and fit the message limit', () => {
  const text = docToDiscord(markdownToDoc(`TheTinkerman_ won. [Guide](https://e.test/g)\n\n${'A long sentence here. '.repeat(300)}`));
  assert.match(text, /TheTinkerman\\_ won\. \[Guide\]\(<https:\/\/e\.test\/g>\)/);
  const parts = splitForDiscord(text);
  assert.ok(parts.length > 1 && parts.every((part) => part.length <= 1900));
  assert.equal(parts.join(' ').replace(/\s+/g, ''), text.replace(/\s+/g, ''));
});
test('numbers missing from the sources are reported', () => {
  assert.deepEqual(unsupportedNumbers('1,656 matches and 99 titles on January 04', '1656 matches 2027-01-04'), ['99']);
});
