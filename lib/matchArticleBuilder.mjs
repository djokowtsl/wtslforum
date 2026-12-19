const FORUM_ORIGIN = 'https://www.wtslforum.com';

const COUNTRY_FLAGS = {
  ARG: '🇦🇷', ARM: '🇦🇲', AUS: '🇦🇺', AUT: '🇦🇹', BEL: '🇧🇪', BIH: '🇧🇦', BLR: '🇧🇾',
  BRA: '🇧🇷', BUL: '🇧🇬', CAN: '🇨🇦', CHI: '🇨🇱', CHN: '🇨🇳', COL: '🇨🇴', CRO: '🇭🇷',
  CZE: '🇨🇿', DEN: '🇩🇰', EGY: '🇪🇬', ENG: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', ESP: '🇪🇸', EST: '🇪🇪', FIN: '🇫🇮',
  FRA: '🇫🇷', GBR: '🇬🇧', GEO: '🇬🇪', GER: '🇩🇪', GRE: '🇬🇷', HUN: '🇭🇺', IND: '🇮🇳',
  IRL: '🇮🇪', ISR: '🇮🇱', ITA: '🇮🇹', JPN: '🇯🇵', KAZ: '🇰🇿', KOR: '🇰🇷', LAT: '🇱🇻',
  LTU: '🇱🇹', MAR: '🇲🇦', MEX: '🇲🇽', NED: '🇳🇱', NOR: '🇳🇴', NZL: '🇳🇿', POL: '🇵🇱',
  POR: '🇵🇹', ROU: '🇷🇴', RSA: '🇿🇦', RUS: '🇷🇺', SCO: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', SLO: '🇸🇮', SRB: '🇷🇸',
  SUI: '🇨🇭', SVK: '🇸🇰', SWE: '🇸🇪', TUN: '🇹🇳', TUR: '🇹🇷', UKR: '🇺🇦', URU: '🇺🇾',
  USA: '🇺🇸', WAL: '🏴󠁧󠁢󠁷󠁬󠁳󠁿',
  AR: '🇦🇷', AU: '🇦🇺', AT: '🇦🇹', BE: '🇧🇪', BR: '🇧🇷', CA: '🇨🇦', CH: '🇨🇭',
  CL: '🇨🇱', CN: '🇨🇳', CO: '🇨🇴', CZ: '🇨🇿', DE: '🇩🇪', DK: '🇩🇰', ES: '🇪🇸',
  FI: '🇫🇮', FR: '🇫🇷', GB: '🇬🇧', UK: '🇬🇧', GR: '🇬🇷', HR: '🇭🇷', HU: '🇭🇺',
  IE: '🇮🇪', IL: '🇮🇱', IN: '🇮🇳', IT: '🇮🇹', JP: '🇯🇵', KR: '🇰🇷', MX: '🇲🇽',
  NL: '🇳🇱', NO: '🇳🇴', NZ: '🇳🇿', PL: '🇵🇱', PT: '🇵🇹', RO: '🇷🇴', RS: '🇷🇸',
  RU: '🇷🇺', SE: '🇸🇪', SI: '🇸🇮', SK: '🇸🇰', TR: '🇹🇷', UA: '🇺🇦', US: '🇺🇸',
  UY: '🇺🇾', ZA: '🇿🇦',
  SPAIN: '🇪🇸', SERBIA: '🇷🇸', FRANCE: '🇫🇷', ITALY: '🇮🇹', GERMANY: '🇩🇪',
  ARGENTINA: '🇦🇷', SWEDEN: '🇸🇪', POLAND: '🇵🇱', AUSTRALIA: '🇦🇺', CANADA: '🇨🇦',
  BRAZIL: '🇧🇷', JAPAN: '🇯🇵', NETHERLANDS: '🇳🇱', SWITZERLAND: '🇨🇭', URUGUAY: '🇺🇾',
  'UNITED STATES': '🇺🇸', 'UNITED KINGDOM': '🇬🇧', ENGLAND: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
};

const NATURAL_STATS = {
  '1st Serve %': 'First serve percentage',
  '1st Serve Won %': 'First serve points won',
  '2nd Serve Won %': 'Second serve points won',
  'Return Points Won %': 'Return points won',
  'Break Points Won %': 'Break points converted',
  'Break Points Saved %': 'Break points saved',
  'Net Points Won %': 'Net points won',
  Aces: 'Aces',
  'Double Faults': 'Double faults',
  Winners: 'Winners',
  'Unforced Errors': 'Unforced errors',
  'Forced Errors': 'Forced errors',
  'Total Points Won': 'Total points won',
  'Average Rally Length': 'Average rally length',
};

export function countryFlagEmoji(country) {
  const raw = String(country ?? '').trim();
  if (!raw) return '';
  if (raw.length <= 8 && /[^\x00-\x7F]/.test(raw)) return raw;
  return COUNTRY_FLAGS[raw.toUpperCase()] || '';
}

export function naturalStatLabel(label) {
  const cleaned = String(label ?? '').trim();
  if (NATURAL_STATS[cleaned]) return NATURAL_STATS[cleaned];
  if (!cleaned) return '';
  const spaced = cleaned.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return spaced ? spaced[0].toUpperCase() + spaced.slice(1).toLowerCase() : '';
}

export function parseInterviewReplyToMatchData(replyBody) {
  const text = String(replyBody ?? '').trim();
  if (!text) return null;

  const headerMatch = text.match(
    /^\*\*(.+?)\s+def\.\s+(.+?)\s+[—-]\s+(.+?),\s+(.+?)\s+\((\d{4}-\d{2}-\d{2});\s*([^)]+)\)\*\*/m,
  );
  const match = headerMatch
    ? {
        winner: headerMatch[1].trim(),
        loser: headerMatch[2].trim(),
        tournament: headerMatch[3].trim(),
        round: headerMatch[4].trim(),
        date: headerMatch[5].trim(),
        score: headerMatch[6].trim(),
      }
    : null;

  const turns = [];
  for (const rawBlock of text.split(/\n\s*\n/)) {
    const line = rawBlock.trim().replace(/\s*\n\s*/g, ' ').trim();
    if (!line || line.startsWith('##') || line.startsWith('**Discord thread:**')) continue;
    if (headerMatch && line === headerMatch[0]) continue;
    if (line.startsWith('*') && line.endsWith('*') && line.includes('Translation:')) {
      if (turns.length > 0) turns[turns.length - 1].translation = line.replace(/^\*+|\*+$/g, '').trim();
      continue;
    }
    const speakerMatch = line.match(/^\*\*([^*]+):\*\*\s*(.+)$/);
    if (!speakerMatch) continue;
    const speaker = speakerMatch[1].trim();
    const quote = speakerMatch[2].trim();
    if (!speaker || !quote || speaker.toLowerCase() === 'discord thread') continue;
    turns.push({
      speaker,
      role: speaker.toLowerCase() === 'wtsl' ? 'interviewer' : 'player',
      text: quote,
    });
  }

  return { match, turns };
}

function textNode(text, marks) {
  return marks?.length ? { type: 'text', text, marks } : { type: 'text', text };
}

function paragraph(content) {
  return { type: 'paragraph', content };
}

function heading(level, text) {
  return { type: 'heading', attrs: { level }, content: [textNode(text)] };
}

function formatPlayerLabel(name, country) {
  const flag = countryFlagEmoji(country);
  return flag ? flag + ' ' + name : name;
}

function parseSets(score) {
  const out = [];
  for (const m of String(score ?? '').matchAll(/(\d{1,2})\s*[-/]\s*(\d{1,2})/g)) {
    out.push([Number(m[1]), Number(m[2])]);
  }
  return out;
}

export function buildMatchInterviewArticle(input) {
  const winner = String(input?.winner ?? '').trim();
  const loser = String(input?.loser ?? '').trim();
  const tournament = String(input?.tournament ?? '').trim();
  const round = String(input?.round ?? '').trim();
  const score = String(input?.score ?? '').trim();
  const date = String(input?.date ?? '').trim();

  if (!winner || !loser || !tournament || !round || !score) {
    throw new Error('Verified match facts require winner, loser, tournament, round, and score.');
  }

  const turns = Array.isArray(input?.turns) ? input.turns : [];
  const sets = parseSets(score);
  const comeback = sets.length >= 3 && sets[0][0] < sets[0][1];
  const straightSets = sets.length >= 2 && sets.every(([l, r]) => l > r);
  const isFinal = round.toLowerCase() === 'final';

  let title;
  if (isFinal && comeback) {
    title = winner + ' fights back in ' + tournament + ' Final to defeat ' + loser;
  } else if (isFinal) {
    title = winner + ' claims ' + tournament + ' title with ' + score + ' win over ' + loser;
  } else if (comeback) {
    title = winner + ' battles back to defeat ' + loser + ' in ' + tournament + ' ' + round;
  } else {
    title = winner + ' defeats ' + loser + ' in ' + tournament + ' ' + round;
  }
  title = title.slice(0, 240);

  const excerpt = (
    winner + ' defeated ' + loser + ' ' + score + ' in the ' + tournament + ' ' + round +
    (date ? ' on ' + date : '') +
    (turns.length ? ' — plus post-match reaction.' : '.')
  ).slice(0, 300);

  const winnerLabel = formatPlayerLabel(winner, input?.winnerCountry);
  const loserLabel = formatPlayerLabel(loser, input?.loserCountry);
  const scoreHeader = tournament + ' · ' + round + (date ? ' · ' + date : '');

  const flowLine = comeback
    ? 'After dropping the opening set ' + sets[0][0] + '-' + sets[0][1] + ', ' + winner + ' turned the match around to close out a ' + score + ' victory.'
    : straightSets
      ? winner + ' stayed in control across straight sets to seal a ' + score + ' win over ' + loser + '.'
      : winner + ' came through against ' + loser + ' by a final score of ' + score + '.';

  const bodyNodes = [
    paragraph([
      textNode(scoreHeader + ' — ', [{ type: 'bold' }]),
      textNode(winnerLabel + ' def. ' + loserLabel + ' (' + score + ')'),
    ]),
    paragraph([
      textNode(winner + ' defeated ' + loser + ' ' + score + ' in the ' + round + ' of ' + tournament + (date ? ' on ' + date : '') + '.'),
    ]),
    paragraph([textNode(flowLine)]),
  ];

  const statsEntries = Object.entries(input?.matchStats || {}).filter(
    ([, v]) => v !== null && v !== undefined && String(v).trim() !== '',
  );
  if (statsEntries.length > 0) {
    bodyNodes.push(heading(2, 'Key match statistics'));
    bodyNodes.push({
      type: 'bulletList',
      content: statsEntries.map(([k, v]) => ({
        type: 'listItem',
        content: [
          paragraph([
            textNode(naturalStatLabel(k) + ': ', [{ type: 'bold' }]),
            textNode(String(v).trim()),
          ]),
        ],
      })),
    });
  }

  if (turns.length > 0) {
    bodyNodes.push({ type: 'horizontalRule' });
    bodyNodes.push(heading(2, 'Post-match interview'));
    const countryByName = {
      [winner.toLowerCase()]: input?.winnerCountry,
      [loser.toLowerCase()]: input?.loserCountry,
    };
    for (const turn of turns) {
      if (turn.role === 'interviewer') {
        bodyNodes.push(paragraph([
          textNode('Q (' + turn.speaker + '): ', [{ type: 'bold' }]),
          textNode(turn.text, [{ type: 'bold' }]),
        ]));
      } else {
        const label = formatPlayerLabel(turn.speaker, countryByName[String(turn.speaker).toLowerCase()]);
        const quoteNodes = [paragraph([textNode(label + ': ', [{ type: 'bold' }]), textNode(turn.text)])];
        if (turn.translation) {
          quoteNodes.push(paragraph([textNode(turn.translation, [{ type: 'italic' }])]));
        }
        bodyNodes.push({ type: 'blockquote', content: quoteNodes });
      }
    }
  }

  const origin = String(input?.forumOrigin || FORUM_ORIGIN).replace(/\/$/, '');
  const tagItem = (label, href) => ({
    type: 'listItem',
    content: [paragraph([href ? textNode(label, [{ type: 'link', attrs: { href } }]) : textNode(label)])],
  });

  bodyNodes.push({ type: 'horizontalRule' });
  bodyNodes.push(heading(3, 'In this story'));
  bodyNodes.push({
    type: 'bulletList',
    content: [
      tagItem(winnerLabel, input?.winnerPlayerId ? origin + '/players/' + input.winnerPlayerId : null),
      tagItem(loserLabel, input?.loserPlayerId ? origin + '/players/' + input.loserPlayerId : null),
      tagItem(tournament, input?.tournamentId ? origin + '/tournaments/' + input.tournamentId : null),
    ],
  });

  const titleDoc = { type: 'doc', content: [paragraph([textNode(title)])] };
  const bodyDoc = { type: 'doc', content: bodyNodes };
  const articleContent = { format: 'wtsl-article-v1', titleDoc, bodyDoc };

  return {
    title,
    excerpt,
    body: JSON.stringify(articleContent),
    titleDoc,
    bodyDoc,
    coverUrl: input?.coverUrl ? String(input.coverUrl).trim() : null,
    published: Boolean(input?.published),
  };
}
