import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMatchInterviewArticle,
  countryFlagEmoji,
  naturalStatLabel,
  parseInterviewReplyToMatchData,
} from '../lib/matchArticleBuilder.mjs';

const SAMPLE_REPLY = [
  '**melkernilsson def. Astiirz_240hz — Sharm Elsheikh, Final (2026-11-11; 6-3,6-2)**',
  '',
  '## Post-match interview transcript',
  '',
  '**Discord thread:** Post-Final Interview: melkernilsson',
  '',
  '**WTSL:** What worked best on serve today?',
  '',
  '**melkernilsson:** I stayed calm on break points and kept my first serve percentage high.',
].join('\n');

test('parses verified match header and verbatim Q&A turns from reply', () => {
  const parsed = parseInterviewReplyToMatchData(SAMPLE_REPLY);
  assert.ok(parsed?.match);
  assert.equal(parsed.match.winner, 'melkernilsson');
  assert.equal(parsed.match.loser, 'Astiirz_240hz');
  assert.equal(parsed.match.tournament, 'Sharm Elsheikh');
  assert.equal(parsed.match.round, 'Final');
  assert.equal(parsed.turns.length, 2);
});

test('builds wtsl-article-v1 with flags, natural stats, verbatim quotes, and story links', () => {
  const parsed = parseInterviewReplyToMatchData(SAMPLE_REPLY);
  const article = buildMatchInterviewArticle({
    ...parsed.match,
    turns: parsed.turns,
    winnerCountry: 'SWE',
    loserCountry: 'FRA',
    winnerPlayerId: 11,
    loserPlayerId: 22,
    tournamentId: 33,
    matchStats: { '1st Serve %': '71%', Aces: 7 },
    published: false,
  });
  assert.equal(countryFlagEmoji('SWE'), '🇸🇪');
  assert.equal(naturalStatLabel('1st Serve %'), 'First serve percentage');
  const doc = JSON.parse(article.body);
  assert.equal(doc.format, 'wtsl-article-v1');
  const serialized = JSON.stringify(doc.bodyDoc);
  assert.ok(serialized.includes('🇸🇪 melkernilsson'));
  assert.ok(serialized.includes('First serve percentage'));
  assert.ok(serialized.includes('https://www.wtslforum.com/players/11'));
  assert.ok(serialized.includes('https://www.wtslforum.com/tournaments/33'));
});

test('fails closed when required match fields are missing', () => {
  assert.throws(() => buildMatchInterviewArticle({ winner: 'A', loser: '', tournament: 'Paris', round: 'Final', score: '6-4,6-4' }));
});
