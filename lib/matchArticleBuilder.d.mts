export interface InterviewTurn {
  speaker: string;
  role: 'interviewer' | 'player';
  text: string;
  translation?: string;
}

export interface ParsedInterviewMatch {
  winner: string;
  loser: string;
  tournament: string;
  round: string;
  date: string;
  score: string;
}

export interface MatchInterviewArticleInput {
  winner: string;
  loser: string;
  tournament: string;
  round: string;
  score: string;
  date?: string;
  turns?: InterviewTurn[];
  winnerCountry?: string | null;
  loserCountry?: string | null;
  winnerPlayerId?: string | number | null;
  loserPlayerId?: string | number | null;
  tournamentId?: string | number | null;
  matchStats?: Record<string, string | number | null | undefined>;
  coverUrl?: string | null;
  published?: boolean;
  forumOrigin?: string;
}

export function countryFlagEmoji(country: string | null | undefined): string;
export function naturalStatLabel(label: string | null | undefined): string;
export function parseInterviewReplyToMatchData(replyBody: string | null | undefined): {
  match: ParsedInterviewMatch | null;
  turns: InterviewTurn[];
} | null;
export function buildMatchInterviewArticle(input: MatchInterviewArticleInput): {
  title: string;
  excerpt: string;
  body: string;
  titleDoc: Record<string, unknown>;
  bodyDoc: Record<string, unknown>;
  coverUrl: string | null;
  published: boolean;
};
