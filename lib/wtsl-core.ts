/**
 * Server-side adapter for the existing WTSL Replit bot/Core API.
 *
 * The Forum never receives Replit database credentials. The existing bot
 * remains authoritative for its domain data. Forum claim approvals use the
 * narrowly scoped matchlog identity-sync endpoint; betting writes remain
 * disabled here.
 */
const base = (process.env.WTSL_CORE_API_URL || '').replace(/\/$/, '');
const token = process.env.WTSL_CORE_API_KEY || '';
// The complete results payload and exact-event verification take longer than
// a small health request. Do not turn normal source latency into empty boards.
export const WTSL_CORE_PUBLIC_TIMEOUT_MS = 20_000;
export const WTSL_CORE_FIXTURES_TIMEOUT_MS = 120_000;
export const WTSL_CORE_OPEN_FIXTURES_TIMEOUT_MS = 20_000;
const WTSL_CORE_ACCOUNT_TIMEOUT_MS = 5_000;
export const WTSL_CORE_LEDGER_TIMEOUT_MS = 20_000;
const WTSL_CORE_CHARACTER_STATS_TIMEOUT_MS = 20_000;
const WTSL_CORE_CHARACTER_CHART_TIMEOUT_MS = 8_000;

type CoreRequestOptions = {
  timeoutMs?: number;
  logLabel?: string;
};

async function core<T>(
  path: string,
  init: RequestInit = {},
  options: CoreRequestOptions = {},
): Promise<T> {
  if (!base) throw new Error('WTSL core API is not configured');
  if (!token) throw new Error('WTSL core API key is not configured');

  const headers = new Headers(init.headers);
  headers.set('accept', 'application/json');
  headers.set('authorization', `Bearer ${token}`);

  const startedAt = Date.now();
  let status: number | null = null;
  const routePath = path.split('?', 1)[0];
  const inferredOptions: CoreRequestOptions =
    routePath === '/api/core/results' || routePath === '/api/core/betting/fixtures'
      ? {
          timeoutMs: routePath.endsWith('/results')
            ? WTSL_CORE_PUBLIC_TIMEOUT_MS
            : WTSL_CORE_FIXTURES_TIMEOUT_MS,
          logLabel: routePath.endsWith('/results') ? 'results' : 'fixtures',
        }
      : {};
  const requestOptions = { ...inferredOptions, ...options };

  try {
    const res = await fetch(`${base}${path}`, {
      ...init,
      headers,
      cache: 'no-store',
      ...(requestOptions.timeoutMs
        ? { signal: init.signal ?? AbortSignal.timeout(requestOptions.timeoutMs) }
        : {}),
    });
    status = res.status;

    if (!res.ok) {
      const body = await res.json().catch(() => null) as { error?: string } | null;
      const error = new Error(
        body?.error || `WTSL core API ${res.status}`,
      ) as Error & {
        statusCode: number;
      };
      error.statusCode = res.status;
      throw error;
    }

    const data = (await res.json()) as T;
    const elapsedMs = Date.now() - startedAt;
    if (requestOptions.logLabel && elapsedMs >= 1_000) {
      console.warn('[wtsl-core] Slow public data request', {
        feed: requestOptions.logLabel,
        elapsedMs,
        status,
      });
    }
    return data;
  } catch (error) {
    const expectedPending = error instanceof Error
      && error.message === 'character_chart_data_pending';
    if (requestOptions.logLabel && !expectedPending) {
      console.warn('[wtsl-core] Public data request failed', {
        feed: requestOptions.logLabel,
        elapsedMs: Date.now() - startedAt,
        status,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });
    }
    throw error;
  }
}

export type CoreFixture = {
  key: string;
  season?: string | number;
  tour?: string;
  tournament?: string;
  tournament_id?: string | number | null;
  first_id?: string | number;
  first_name?: string;
  first_avatar?: string | null;
  first_flag?: string | null;
  first_country?: string | null;
  second_id?: string | number;
  second_name?: string;
  second_avatar?: string | null;
  second_flag?: string | null;
  second_country?: string | null;
  odds_one?: number | string;
  odds_two?: number | string;
  scheduled_at?: string | null;
  round_deadline?: string | null;
  status: string;
  pool_total?: number | string;
  pool_one?: number | string;
  pool_two?: number | string;
  // Only present on settled fixtures (status 'settled', from recent_settled).
  winner_id?: string | number | null;
  result_note?: string | null;
  settled_at?: string | null;
  total_bets?: number;
  first_bets?: number;
  second_bets?: number;
};

export type CorePredictionRow = {
  challonge_user_id: string;
  challonge_username: string | null;
  prediction_name: string | null;
  discord_user_id: number | null;
  tournaments: number;
  tournaments_won: number;
  total_score: number;
  total_score_potential: number;
  total_picks: number;
  total_picks_potential: number;
  total_losers_bracket_points: number;
  average_score: number;
};

export type CoreMatchlogLeaderboardRow = {
  player: string;
  tour: string;
  source: string;
  matches: number;
  ratings: Record<string, number>;
  metrics: Record<string, number>;
};

export type CoreMatchlogIdentity = {
  discord_user_id: string | number;
  tour: string;
  player_name: string;
  wtsl_player_id: string | null;
};

export type CoreMatchlogIdentitySyncInput = {
  discord_user_id: string;
  tour: 'atp' | 'wta';
  player_name: string;
  wtsl_player_id: string;
};

export type CoreMatchlogIdentitySyncResult = {
  status: 'synced' | 'already_synced' | 'conflict';
  reason?: string;
};

export type CoreCharacterRecommendation = {
  character: string;
  score: number;
  style: string;
  strength_group: string;
  development_group: string;
  training_group: string;
  player_strength_metric?: { metric: string; value?: number; percentile: number } | null;
  player_development_metric?: { metric: string; value?: number; percentile: number } | null;
  edge_details: { attribute: string; value: number; percentile: number }[];
  mechanics_reason: string;
  development_route: string;
  tradeoff: string;
};

export type CoreCharacterRecommendationMetric = {
  label: string;
  group: 'serve' | 'return' | 'rally';
  value: number;
  percentile: number;
  players: number;
};

export type CoreMatchSchedulerExtensionState = {
  status:
    | 'none'
    | 'negotiating'
    | 'renegotiating'
    | 'agreed'
    | 'rejected'
    | 'withdrawn';
  requested_by_user_id: string | null;
  requested_by_name: string;
  requested_at: string;
  reason: string;
  latest_allowed_utc: string;
  agreed_slot_utc: string;
  agreed_by_user_id: string | null;
  agreed_by_name: string;
  agreed_at: string;
  rejected_at: string;
  rejected_by_user_id: string | null;
  rejected_by_name: string;
  rejection_note: string;
  revision: number;
};

export type CoreMatchSchedulerWebState = {
  status: 'pending' | 'confirmed';
  proposed_by_user_id: string | null;
  proposed_by_name: string;
  proposed_at: string;
  timezone: string;
  slots_utc: string[];
  availability_by_user?: Record<string, CoreMatchSchedulerUserAvailability>;
  declined_proposals?: Array<{
    proposed_by_user_id: string | null;
    proposed_by_name: string;
    declined_by_user_id: string | null;
    declined_by_name: string;
    declined_at: string;
    slots_utc: string[];
  }>;
  confirmed_slot_utc: string;
  confirmed_by_user_id: string | null;
  confirmed_by_name: string;
  confirmed_at: string;
  revision: number;
  extension: CoreMatchSchedulerExtensionState;
  exact_time_window_owner_id?: string | null;
};

export type CoreMatchSchedulerAvailabilityWindow = {
  start_utc: string;
  end_utc: string;
};

export type CoreMatchSchedulerUserAvailability = {
  user_id?: string;
  submitted_by_name: string;
  submitted_at: string;
  timezone: string;
  windows: CoreMatchSchedulerAvailabilityWindow[];
};

export type CoreMatchSchedulerParticipant = {
  name: string;
  user_id: string | null;
  timezone: string;
  zone_hint?: string;
};

export type CoreMatchSchedulerAvailability = {
  submitted_by_name: string;
  timezone: string;
  windows: CoreMatchSchedulerAvailabilityWindow[];
};

export type CoreMatchSchedulerRecord = {
  schedule_id: string;
  tournament_id: string;
  tournament: string;
  round: string;
  match_id: string;
  players: string[];
  status: string;
  deadline: string;
  draw_url: string;
  thread_url: string;
  web_url: string;
  created_at: string;
  availability: CoreMatchSchedulerAvailability;
  web_scheduler: CoreMatchSchedulerWebState;
  participants?: CoreMatchSchedulerParticipant[];
};

export type CoreMatchSchedulerStoredRecord = {
  schedule_id: string;
  tournament_id: string;
  tournament_name: string;
  round_name: string;
  source_match_id: string;
  player_one: string;
  player_two: string;
  player_one_user_id?: number | string | null;
  player_two_user_id?: number | string | null;
  status: string;
  is_test: boolean;
  created_at: string;
  metadata: Record<string, unknown> | string;
};

export type CoreMatchSchedulerOpenMatch = {
  tournament_id: string;
  tournament: string;
  match_id: string;
  round: string;
  players: string[];
  deadline: string;
  draw_url: string;
  opponent_verified: boolean;
  opponent_timezone?: string;
  opponent_name?: string;
  opponent_zone_hint?: string;
  schedule: CoreMatchSchedulerRecord | null;
};

export type CoreMatchSchedulerState = {
  verified: boolean;
  matches: CoreMatchSchedulerOpenMatch[];
  schedules: CoreMatchSchedulerRecord[];
};

export type CoreMatchSchedulerAction =
  | {
      action: 'create';
      tournament_id: string;
      match_id: string;
      availability_timezone?: string;
      availability_windows?: CoreMatchSchedulerAvailabilityWindow[];
    }
  | {
      action: 'propose';
      schedule_id: string;
      windows: CoreMatchSchedulerAvailabilityWindow[];
      timezone: string;
    }
  | {
      action: 'decline_and_propose';
      schedule_id: string;
      windows: CoreMatchSchedulerAvailabilityWindow[];
      timezone: string;
    }
  | {
      action: 'propose_exact_time';
      schedule_id: string;
      slot_utc: string;
      timezone: string;
    }
  | {
      action: 'set_timezone';
      schedule_id: string;
      timezone: string;
    }
  | {
      action: 'confirm';
      schedule_id: string;
      slot_utc: string;
    }
  | {
      action: 'request_extension';
      schedule_id: string;
      reason: string;
    };

export type CoreMatchSchedulerActionResult = {
  ok: boolean;
  message?: string;
  schedule?: CoreMatchSchedulerRecord;
};

export const WTSL_CORE_CHARACTER_RECOMMENDATION_TIMEOUT_MS = 12_000;

export const wtslCore = {
  configured: () => Boolean(base && token),

  health: () =>
    core<{ ok: boolean; mode: string }>('/api/core/health'),

  capabilities: () =>
    core<{
      read_only: boolean;
      sources: Record<string, unknown>;
      write_operations: boolean;
    }>('/api/core/capabilities'),

  fixtures: async () => {
    const result = await core<{
      open: CoreFixture[];
      recent_settled: CoreFixture[];
    }>(
      '/api/core/betting/fixtures', { method: 'POST' });
    return result.open;
  },

  /** Both the open board and the bot's recently-settled fixtures in one call. */
  fixturesBoard: async () =>
    core<{
      open: CoreFixture[];
      recent_settled: CoreFixture[];
    }>(
      '/api/core/betting/fixtures', { method: 'POST' }),

  /** Verified open fixtures only; dashboard reads must not scan settlements. */
  openFixtures: async () => {
    const result = await core<{
      open: CoreFixture[];
      recent_settled: CoreFixture[];
    }>(
      '/api/core/betting/fixtures?include_recent_settled=false',
      {},
      { timeoutMs: WTSL_CORE_OPEN_FIXTURES_TIMEOUT_MS, logLabel: 'open-fixtures' },
    );
    return result.open;
  },

  fixture: (fixtureKey: string | number) =>
    core<CoreFixture>(
      `/api/core/betting/fixtures/${encodeURIComponent(String(fixtureKey))}`,
    ),

  balance: (discordId: string) =>
    core<{
      discord_user_id: string | number;
      balance: number | string;
      total_staked?: number | string;
      total_returned?: number | string;
      total_profit?: number | string;
    }>(
      `/api/core/betting/account/${encodeURIComponent(discordId)}`,
      {},
      { timeoutMs: WTSL_CORE_ACCOUNT_TIMEOUT_MS, logLabel: 'account-balance' },
    ),

  bets: (discordId: string) =>
    core<unknown[]>(
      `/api/core/betting/account/${encodeURIComponent(discordId)}/bets`,
      {},
      { timeoutMs: WTSL_CORE_LEDGER_TIMEOUT_MS, logLabel: 'account-bets' },
    ),

  leaderboard: () =>
    core<unknown[]>('/api/core/betting/leaderboard'),

  predictionsLeaderboard: (limit = 100) =>
    core<CorePredictionRow[]>(
      `/api/core/predictions/leaderboard?limit=${encodeURIComponent(String(limit))}`,
    ),

  matchlogLeaderboard: (tour: 'atp' | 'wta', minMatches = 20) =>
    core<{
      tour: string;
      min_matches: number;
      rows: CoreMatchlogLeaderboardRow[];
    }>(
      `/api/core/matchlog/leaderboard?tour=${encodeURIComponent(tour)}&min_matches=${encodeURIComponent(String(minMatches))}`,
    ),

  matchlogIdentities: (discordId: string) =>
    core<{ identities: CoreMatchlogIdentity[] }>(
      `/api/core/matchlog/identities?discord_user_id=${encodeURIComponent(discordId)}`,
      { signal: AbortSignal.timeout(5000) },
    ),

  /** The bot accepts only identity links approved on the Forum or WTSL server. */
  syncMatchlogIdentity: async (identity: CoreMatchlogIdentitySyncInput) => {
    const response = await core<{ ok: boolean; results: CoreMatchlogIdentitySyncResult[] }>(
      '/api/core/matchlog/identities/sync',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ identities: [identity] }),
        signal: AbortSignal.timeout(5000),
      },
    );
    const result = response.results?.[0];
    if (!result) throw new Error('WTSL Core API returned no identity sync result.');
    if (!response.ok || result.status === 'conflict') {
      throw new Error(result.reason || 'WTSL Core API rejected the approved identity.');
    }
    return result;
  },

  results: (days?: number) =>
    core<unknown[]>(
      days == null
        ? '/api/core/results'
        : `/api/core/results?days=${encodeURIComponent(String(days))}`,
      {},
      { timeoutMs: WTSL_CORE_PUBLIC_TIMEOUT_MS, logLabel: 'results' },
    ),

  characterStats: (query: {
    tour: 'all' | 'atp' | 'wta';
    character?: string;
    compare?: string;
    attribute?: string;
    includeProfile?: boolean;
    includeOfficial?: boolean;
    includeChartData?: boolean;
  }) => {
    const params = new URLSearchParams({ tour: query.tour });
    if (query.character) params.set('character', query.character);
    if (query.compare) params.set('compare', query.compare);
    if (query.attribute) params.set('attribute', query.attribute);
    if (query.includeProfile === false) params.set('include_profile', 'false');
    if (query.includeChartData) params.set('include_chart_data', 'true');
    if (query.includeOfficial !== undefined) {
      params.set('include_official', String(query.includeOfficial));
    }
    return core<Record<string, unknown>>(
      `/api/core/character-stats?${params.toString()}`,
      {},
      {
        timeoutMs: query.includeChartData
          ? WTSL_CORE_CHARACTER_CHART_TIMEOUT_MS
          : WTSL_CORE_CHARACTER_STATS_TIMEOUT_MS,
        logLabel: 'character-stats',
      },
    );
  },

  characterRecommendations: async (query: {
    tour: 'atp' | 'wta';
    metrics: CoreCharacterRecommendationMetric[];
  }) => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await core<{
          tour: string;
          recommendations: CoreCharacterRecommendation[];
        }>(
          '/api/core/character-recommendations',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(query),
            signal: AbortSignal.timeout(
              WTSL_CORE_CHARACTER_RECOMMENDATION_TIMEOUT_MS,
            ),
          },
        );
      } catch (error) {
        const pending = error instanceof Error
          && error.message === 'character_recommendations_pending';
        if (!pending || attempt >= 11) throw error;
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }
  },

  matchSchedules: () =>
    core<CoreMatchSchedulerStoredRecord[]>('/api/core/match-schedules'),

  matchSchedulerState: (discordId: string) =>
    core<CoreMatchSchedulerState>(
      `/api/core/match-scheduler?discord_user_id=${encodeURIComponent(discordId)}`,
      {},
      {
        timeoutMs: WTSL_CORE_FIXTURES_TIMEOUT_MS,
        logLabel: 'match-scheduler',
      },
    ),

  matchSchedulerDetail: (discordId: string, scheduleId: string) =>
    core<{ schedule: CoreMatchSchedulerRecord }>(
      `/api/core/match-scheduler/${encodeURIComponent(scheduleId)}?discord_user_id=${encodeURIComponent(discordId)}`,
      {},
      {
        timeoutMs: WTSL_CORE_PUBLIC_TIMEOUT_MS,
        logLabel: 'match-scheduler-detail',
      },
    ),

  matchSchedulerAction: (
    discordId: string,
    action: CoreMatchSchedulerAction,
  ) =>
    core<CoreMatchSchedulerActionResult>(
      '/api/core/match-scheduler',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...action,
          discord_user_id: discordId,
        }),
      },
      {
        timeoutMs: 90_000,
        logLabel: 'match-scheduler-action',
      },
    ),

  // Intentionally unavailable until the Replit API exposes an authenticated
  // write endpoint. This prevents the Forum from creating a second ledger.
  placeBet: async (_payload: {
    discordId: string;
    fixtureId: string | number;
    selectionId: string | number;
    stake: number;
  }) => {
    throw new Error(
      'Bet placement is currently read-only. The WTSL Core API does not expose a betting write endpoint yet.',
    );
  },
};
