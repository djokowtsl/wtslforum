/** Builds the verified fact sheet a newsletter is written from. Pure: no network or database. */
export type NewsletterMatch = { tour: string; winner: string; loser: string; score: string; date: string; tournament: string; round: string };
export type NewsletterEvent = {
  tour: string; name: string; category: string; status: string; startDate: string | null; champion: string | null; url: string;
};
export type NewsletterRanking = { tour: string; rank: number | null; name: string; url: string };

export function parseCsv(value: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < value.length; i += 1) {
    const c = value[i];
    if (quoted) {
      if (c === '"' && value[i + 1] === '"') { field += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && !field) quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field.replace(/\r$/, '')); if (row.some(Boolean)) rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field || row.length) { row.push(field.replace(/\r$/, '')); if (row.some(Boolean)) rows.push(row); }
  return rows;
}

/** The official export lists the winner as "Player 1". */
export function parseMatchExport(csv: string, tour: string): NewsletterMatch[] {
  const [head, ...rows] = parseCsv(csv.replace(/^\uFEFF/, ''));
  const names = (head ?? []).map((cell) => cell.trim());
  const at = (name: string) => names.indexOf(name);
  const columns = ['Player 1', 'Player 2', 'Result', 'Date', 'Tournament', 'Round'].map(at);
  if (columns.some((index) => index < 0)) throw new Error('The WTSL results export has changed format.');
  const [p1, p2, result, date, tournament, round] = columns;
  return rows.flatMap((cells) => {
    const day = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec((cells[date] ?? '').trim());
    const winner = (cells[p1] ?? '').trim();
    const loser = (cells[p2] ?? '').trim();
    if (!day || !winner || !loser) return [];
    return [{
      tour, winner, loser, score: (cells[result] ?? '').trim(), date: `${day[3]}-${day[2]}-${day[1]}`,
      tournament: (cells[tournament] ?? '').replace(/^Tennis Elbow 4 \([^)]*\)\s*/, '').trim(), round: (cells[round] ?? '').trim(),
    }];
  });
}

/** Walkovers, coin tosses and blank scores are results, but nobody played them. */
export function wasPlayed(score: string): boolean {
  return /[1-9]\d*-\d+|\d+-[1-9]/.test(score) && !/walk|coin|bct|w\/o/i.test(score);
}

const nameKey = (value: string) => value.replace(/\(F\)/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const inRange = (date: string | null, from: string, to: string) => Boolean(date && date >= from && date <= to);

export function finalsBetween(matches: NewsletterMatch[], events: NewsletterEvent[], from: string, to: string) {
  const last = new Map<string, NewsletterMatch>();
  for (const match of matches) {
    if (!/^final$/i.test(match.round)) continue;
    const key = `${match.tour}|${match.date.slice(0, 4)}|${nameKey(match.tournament)}`;
    const previous = last.get(key);
    // Double-elimination events can hold two finals; the later one decides the title.
    if (!previous || match.date > previous.date) last.set(key, match);
  }
  return [...last.values()].filter((match) => inRange(match.date, from, to)).flatMap((match) => {
    const event = events.find((item) => item.tour === match.tour && nameKey(item.name) === nameKey(match.tournament)
      && item.startDate?.slice(0, 4) === match.date.slice(0, 4));
    if (event && event.status !== 'completed') return [];
    return [{ ...match, category: event?.category ?? '' }];
  }).sort((a, b) => a.date.localeCompare(b.date));
}

export function yearSummary(matches: NewsletterMatch[], events: NewsletterEvent[], tour: string, year: number, throughDate: string) {
  const prefix = `${year}-`;
  const own = matches.filter((match) => match.tour === tour && match.date <= throughDate);
  const played = own.filter((match) => match.date.startsWith(prefix) && wasPlayed(match.score));
  const before = new Set(own.filter((match) => match.date < prefix).flatMap((match) => [match.winner.toLowerCase(), match.loser.toLowerCase()]));
  const players = new Set(played.flatMap((match) => [match.winner.toLowerCase(), match.loser.toLowerCase()]));
  const wins = new Map<string, number>();
  const losses = new Map<string, number>();
  for (const match of played) {
    wins.set(match.winner, (wins.get(match.winner) ?? 0) + 1);
    losses.set(match.loser, (losses.get(match.loser) ?? 0) + 1);
  }
  const done = events.filter((event) => event.tour === tour && event.status === 'completed' && event.startDate?.startsWith(prefix) && event.champion);
  const titles = new Map<string, number>();
  for (const event of done) titles.set(event.champion!, (titles.get(event.champion!) ?? 0) + 1);
  const rank = (map: Map<string, number>) => [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return {
    matches: played.length, players: players.size, newPlayers: [...players].filter((name) => !before.has(name)).length,
    events: done.length, champions: titles.size, titles: rank(titles).slice(0, 8),
    wins: rank(wins).slice(0, 8).map(([name, count]) => [name, count, losses.get(name) ?? 0] as [string, number, number]),
  };
}

export type FactsInput = {
  matches: NewsletterMatch[]; events: NewsletterEvent[]; rankings: NewsletterRanking[];
  from: string; to: string; yearReview: boolean;
};

/** Plain-text fact sheet: shown to staff beside the draft and sent to the writer as its only tour source. */
export function buildFactSheet({ matches, events, rankings, from, to, yearReview }: FactsInput): string {
  const lines = [`PERIOD: ${from} to ${to}`];
  const tours = [...new Set([...events.map((event) => event.tour), ...matches.map((match) => match.tour)])];
  lines.push('', 'FINALS PLAYED IN THIS PERIOD (tour | event | category | winner d. runner-up | score | date)');
  const finals = finalsBetween(matches, events, from, to);
  for (const f of finals) lines.push(`${f.tour} | ${f.tournament} | ${f.category || 'category unknown'} | ${f.winner} d. ${f.loser} | ${f.score || 'score not recorded'} | ${f.date}`);
  if (!finals.length) lines.push('None recorded.');

  const semis = matches.filter((match) => /^semi-final$/i.test(match.round) && inRange(match.date, from, to)
    && finals.some((f) => f.tour === match.tour && nameKey(f.tournament) === nameKey(match.tournament) && /slam|1000|finals/i.test(f.category)));
  if (semis.length) {
    lines.push('', 'SEMI-FINALS AT THE BIGGEST EVENTS');
    for (const s of semis) lines.push(`${s.tour} | ${s.tournament} | ${s.winner} d. ${s.loser} | ${s.score} | ${s.date}`);
  }

  lines.push('', 'CURRENT RANKINGS');
  // ATP only: the other tours' ranking pages currently list new players with no points above the leaders.
  const top = rankings.filter((row) => row.tour === 'ATP' && row.rank).sort((a, b) => a.rank! - b.rank!).slice(0, 5);
  lines.push(top.length ? `ATP: ${top.map((row) => `${row.rank}. ${row.name}`).join(', ')}` : 'Not available.');

  const open = events.filter((event) => event.status === 'ongoing');
  const next = events.filter((event) => event.status === 'upcoming' && event.startDate && event.startDate >= to)
    .sort((a, b) => a.startDate!.localeCompare(b.startDate!));
  lines.push('', 'UNDERWAY NOW');
  for (const e of open) lines.push(`${e.tour} | ${e.name} | ${e.category} | started ${e.startDate ?? 'date unknown'}`);
  if (!open.length) lines.push('Nothing listed.');
  lines.push('', 'COMING UP');
  for (const e of next.slice(0, 12)) lines.push(`${e.tour} | ${e.name} | ${e.category} | starts ${e.startDate}`);
  if (!next.length) lines.push('Nothing listed.');

  if (yearReview) {
    const year = Number(to.slice(0, 4));
    for (const tour of tours) {
      const now = yearSummary(matches, events, tour, year, to);
      if (!now.matches) continue;
      const then = yearSummary(matches, events, tour, year - 1, `${year - 1}-12-31`);
      lines.push('', `${tour} IN ${year} (matches exclude walkovers and coin tosses)`);
      lines.push(`${now.matches} matches played, ${now.players} players, ${now.newPlayers} of them new to this tour; ${now.events} completed events, ${now.champions} different champions.`);
      if (then.matches) lines.push(`${year - 1} for comparison: ${then.matches} matches played, ${then.players} players.`);
      if (now.titles.length) lines.push(`Most titles: ${now.titles.map(([name, count]) => `${name} ${count}`).join(', ')}`);
      lines.push(`Most wins (won-lost): ${now.wins.map(([name, w, l]) => `${name} ${w}-${l}`).join(', ')}`);
    }
  }
  return lines.join('\n');
}
