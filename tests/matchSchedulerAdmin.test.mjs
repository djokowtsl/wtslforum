import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { transformSync } = require('next/dist/build/swc');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function loadModule(path, mocks) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const { code } = transformSync(source, {
    jsc: { parser: { syntax: 'typescript', tsx: path.endsWith('.tsx') }, target: 'es2022' },
    module: { type: 'commonjs' },
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', 'React', code)((name) => {
    if (name in mocks) return mocks[name];
    if (name.startsWith('node:')) return require(name);
    throw new Error(`Unexpected module dependency: ${name}`);
  }, module, module.exports, React);
  return module.exports;
}

const jsxRuntime = {
  Fragment: Symbol.for('react.fragment'),
  jsx: (type, props) => ({ type, props }),
  jsxs: (type, props) => ({ type, props }),
};

const schedulerTime = loadModule('lib/match-scheduler-time.ts', {});

function rawSchedule(overrides = {}) {
  return {
    schedule_id: 'MS-TEST-ABC123',
    tournament_id: 'tournament-1',
    tournament_name: 'Orleans',
    round_name: 'Quarter-final',
    source_match_id: 'match-4',
    player_one: 'Player One',
    player_two: 'Player Two',
    player_one_user_id: 12345,
    player_two_user_id: 67890,
    thread_id: 98765,
    status: 'active',
    is_test: false,
    created_at: '2026-11-17T12:00:00Z',
    metadata: {
      deadline_at: '2026-11-20T12:00:00Z',
      draw_url: 'https://draw.example.test/orleans',
      initial_availability: {
        submitted_by_name: 'Player One',
        timezone: 'Europe/London',
        windows: [{
          start_utc: '2026-11-18T10:00:00Z',
          end_utc: '2026-11-18T14:00:00Z',
        }],
      },
      web_scheduler: {
        status: 'pending',
        proposed_by_user_id: 12345,
        proposed_by_name: 'Player One',
        proposed_at: '2026-11-17T13:00:00Z',
        timezone: 'Europe/London',
        slots_utc: ['2026-11-18T11:00:00Z'],
        availability_windows_by_user: {
          '12345': {
            submitted_by_name: 'Player One',
            submitted_at: '2026-11-17T12:30:00Z',
            timezone: 'Europe/London',
            windows: [{
              start_utc: '2026-11-18T10:00:00Z',
              end_utc: '2026-11-18T14:00:00Z',
            }],
          },
          '67890': {
            submitted_by_name: 'Player Two',
            submitted_at: '2026-11-17T12:45:00Z',
            timezone: 'UTC',
            windows: [{
              start_utc: '2026-11-18T11:00:00Z',
              end_utc: '2026-11-18T15:00:00Z',
            }],
          },
          '99999': {
            submitted_by_name: 'Unexpected user',
            windows: [{
              start_utc: '2026-11-18T11:00:00Z',
              end_utc: '2026-11-18T15:00:00Z',
            }],
          },
        },
        confirmed_by_user_id: 67890,
        confirmed_by_name: 'Player Two',
        confirmed_at: '',
        revision: 2,
        extension: {
          status: 'negotiating',
          requested_by_user_id: 12345,
          requested_by_name: 'Player One',
          requested_at: '2026-11-17T13:00:00Z',
          reason: 'Need another day to coordinate.',
          latest_allowed_utc: '2026-11-22T12:00:00Z',
          revision: 1,
        },
      },
    },
    ...overrides,
  };
}

test('admin schedule serialization omits private identifiers and test fixtures', () => {
  const { serializeAdminMatchSchedule } = loadModule('lib/matchSchedulerAdmin.ts', {
    './wtsl-core': { wtslCore: { matchSchedules: async () => [] } },
    './match-scheduler-time': schedulerTime,
  });
  const schedule = serializeAdminMatchSchedule(rawSchedule());

  assert.ok(schedule);
  assert.deepEqual(schedule.players, ['Player One', 'Player Two']);
  assert.equal(schedule.thread_url, '');
  assert.equal(schedule.web_scheduler.proposed_by_user_id, null);
  assert.equal(schedule.web_scheduler.confirmed_by_user_id, null);
  assert.equal(schedule.web_scheduler.extension.requested_by_user_id, null);
  assert.deepEqual(Object.keys(schedule.web_scheduler.availability_by_user), ['player-1', 'player-2']);
  assert.equal(schedule.web_scheduler.availability_by_user['player-1'].submitted_by_name, 'Player One');
  assert.equal(schedule.web_scheduler.availability_by_user['player-2'].windows.length, 1);
  assert.equal(JSON.stringify(schedule).includes('12345'), false);
  assert.equal(JSON.stringify(schedule).includes('67890'), false);
  assert.equal(JSON.stringify(schedule).includes('98765'), false);
  assert.equal(serializeAdminMatchSchedule(rawSchedule({ is_test: true })), null);
  assert.equal(serializeAdminMatchSchedule(rawSchedule({ schedule_id: 'invalid' })), null);
});

test('admin schedule helpers return newest real schedules and support detail lookup', async () => {
  const { getAdminMatchSchedules, getAdminMatchSchedule } = loadModule('lib/matchSchedulerAdmin.ts', {
    './match-scheduler-time': schedulerTime,
    './wtsl-core': {
      wtslCore: {
        matchSchedules: async () => [
          rawSchedule({ schedule_id: 'MS-TEST-OLDER1', created_at: '2026-11-15T12:00:00Z' }),
          rawSchedule({ schedule_id: 'MS-TEST-NEWER1', created_at: '2026-11-18T12:00:00Z' }),
          rawSchedule({ schedule_id: 'MS-TEST-FIXTURE', is_test: true }),
        ],
      },
    },
  });

  const schedules = await getAdminMatchSchedules();
  assert.deepEqual(schedules.map((schedule) => schedule.schedule_id), [
    'MS-TEST-NEWER1',
    'MS-TEST-OLDER1',
  ]);
  assert.equal((await getAdminMatchSchedule('MS-TEST-OLDER1')).schedule_id, 'MS-TEST-OLDER1');
  assert.equal(await getAdminMatchSchedule('MS-TEST-MISSING'), null);
});

test('admin schedule list page rejects non-admins before loading all schedules', async () => {
  let listLoads = 0;
  const page = loadModule('app/admin/match-scheduler/page.tsx', {
    'next/navigation': {
      redirect: (path) => { throw new Error(`redirect:${path}`); },
    },
    '@/components/AdminMatchSchedulerList': {},
    '@/components/PageHero': {},
    '@/lib/auth': { getSession: async () => ({ isAdmin: false }) },
    '@/lib/matchSchedulerAdmin': {
      getAdminMatchSchedules: async () => {
        listLoads += 1;
        return [];
      },
    },
    'react/jsx-runtime': jsxRuntime,
  });

  await assert.rejects(page.default(), /redirect:\/$/);
  assert.equal(listLoads, 0);
});

test('admins can open direct schedule links in read-only mode', async () => {
  const schedule = { schedule_id: 'MS-TEST-ABC123' };
  const scheduleDetail = () => null;
  let lookedUpId = '';
  const page = loadModule('app/match-scheduler/[scheduleId]/page.tsx', {
    'next/link': () => null,
    '@/components/PageHero': () => null,
    '@/components/MatchSchedulerDetail': scheduleDetail,
    '@/lib/auth': { getSession: async () => ({ discordId: 'admin-42', isAdmin: true }) },
    '@/lib/wtsl-core': {
      wtslCore: {
        matchSchedulerDetail: async () => { throw new Error('not a participant'); },
      },
    },
    '@/lib/matchSchedulerAdmin': {
      getAdminMatchSchedule: async (scheduleId) => {
        lookedUpId = scheduleId;
        return schedule;
      },
    },
    'react/jsx-runtime': jsxRuntime,
  });

  const result = await page.default({ params: Promise.resolve({ scheduleId: schedule.schedule_id }) });
  const detail = result.props.children.find((child) => child.type === scheduleDetail);
  assert.equal(lookedUpId, schedule.schedule_id);
  assert.ok(detail);
  assert.equal(detail.props.initialSchedule, schedule);
  assert.equal(detail.props.viewerDiscordId, 'admin-42');
  assert.equal(detail.props.readOnly, true);
});

test('non-admin direct links never use the admin schedule fallback', async () => {
  let adminLookups = 0;
  const page = loadModule('app/match-scheduler/[scheduleId]/page.tsx', {
    'next/link': () => null,
    '@/components/PageHero': () => null,
    '@/components/MatchSchedulerDetail': () => null,
    '@/lib/auth': { getSession: async () => ({ discordId: 'member-7', isAdmin: false }) },
    '@/lib/wtsl-core': {
      wtslCore: {
        matchSchedulerDetail: async () => { throw new Error('not a participant'); },
      },
    },
    '@/lib/matchSchedulerAdmin': {
      getAdminMatchSchedule: async () => {
        adminLookups += 1;
        return { schedule_id: 'MS-TEST-ABC123' };
      },
    },
    'react/jsx-runtime': jsxRuntime,
  });

  const result = await page.default({ params: Promise.resolve({ scheduleId: 'MS-TEST-ABC123' }) });
  assert.equal(adminLookups, 0);
  assert.equal(result.type, jsxRuntime.Fragment);
});

test('Forum route accepts an explicit decline-and-availability counter-offer', async () => {
  const calls = [];
  const route = loadModule('app/api/match-scheduler/route.ts', {
    'next/server': {
      NextResponse: {
        json: (body, options = {}) => ({
          body,
          status: options.status ?? 200,
        }),
      },
    },
    zod: require('zod'),
    '@/lib/auth': { getSession: async () => ({ discordId: '12345' }) },
    '@/lib/wtsl-core': {
      wtslCore: {
        matchSchedulerAction: async (discordId, action) => {
          calls.push({ discordId, action });
          return { ok: true };
        },
      },
    },
  });
  const payload = {
    action: 'decline_and_propose',
    schedule_id: 'MS-TEST-ABC123',
    timezone: 'Europe/London',
    windows: [{
      start_utc: '2026-12-22T12:30:00Z',
      end_utc: '2026-12-22T14:30:00Z',
    }],
  };
  const response = await route.POST({ json: async () => payload });
  assert.equal(response.status, 200);
  assert.deepEqual(calls, [{ discordId: '12345', action: payload }]);

  const invalid = await route.POST({
    json: async () => ({ ...payload, windows: [] }),
  });
  assert.equal(invalid.status, 400);
});

test('read-only schedule detail shows availability but renders no actions', () => {
  const { serializeAdminMatchSchedule } = loadModule('lib/matchSchedulerAdmin.ts', {
    './wtsl-core': { wtslCore: { matchSchedules: async () => [] } },
    './match-scheduler-time': schedulerTime,
  });
  const Link = ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children);
  const detail = loadModule('components/MatchSchedulerDetail.tsx', {
    'next/link': Link,
    'next/navigation': { useRouter: () => ({ refresh() {} }) },
    react: React,
    'react/jsx-runtime': require('react/jsx-runtime'),
    '@/components/AvailabilityPlanner': () => null,
    '@/lib/match-scheduler-time': schedulerTime,
  }).default;
  const storedSchedule = rawSchedule();
  storedSchedule.metadata.web_scheduler.declined_proposals = [{
    proposed_by_user_id: 12345,
    proposed_by_name: 'Player One',
    declined_by_user_id: 67890,
    declined_by_name: 'Player Two',
    declined_at: '2026-11-17T14:00:00Z',
    slots_utc: ['2026-11-18T11:00:00Z'],
  }];
  const schedule = serializeAdminMatchSchedule(storedSchedule);
  const html = renderToStaticMarkup(React.createElement(detail, {
    initialSchedule: schedule,
    viewerDiscordId: 'admin-42',
    readOnly: true,
  }));

  assert.match(html, /Read-only staff view/);
  assert.match(html, /Player One/);
  assert.match(html, /Declined proposed times/);
  assert.match(html, /Player Two declined times from Player One/);
  assert.equal(html.includes('12345'), false);
  assert.equal(html.includes('67890'), false);
  assert.equal((html.match(/<button\b/g) ?? []).length, 0);
  assert.equal(html.includes('Open private Discord thread'), false);
});

test('participants can pick a start inside the other player’s shared window', () => {
  const Link = ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children);
  const detail = loadModule('components/MatchSchedulerDetail.tsx', {
    'next/link': Link,
    'next/navigation': { useRouter: () => ({ refresh() {} }) },
    react: React,
    'react/jsx-runtime': require('react/jsx-runtime'),
    '@/components/AvailabilityPlanner': () => null,
    '@/lib/match-scheduler-time': schedulerTime,
  }).default;
  const schedule = {
    schedule_id: 'MS-TEST-ABC123',
    tournament: 'Orleans',
    round: 'Quarter-final',
    status: 'active',
    players: ['Player One', 'Player Two'],
    deadline: '2026-12-27T23:59:00Z',
    draw_url: '',
    thread_url: '',
    availability: { submitted_by_name: 'Player One', timezone: 'Europe/London', windows: [] },
    participants: [
      { name: 'Player One', user_id: '12345', timezone: 'Europe/London' },
      { name: 'Player Two', user_id: '67890', timezone: 'America/New_York' },
    ],
    web_scheduler: {
      status: 'pending',
      proposed_by_user_id: null,
      proposed_by_name: '',
      proposed_at: '',
      timezone: '',
      slots_utc: [],
      availability_by_user: {
        '67890': {
          submitted_by_name: 'Player Two',
          submitted_at: '2026-12-21T08:00:00Z',
          timezone: 'America/New_York',
          windows: [{
            start_utc: '2026-12-22T10:00:00Z',
            end_utc: '2026-12-22T14:00:00Z',
          }],
        },
      },
      confirmed_slot_utc: '',
      confirmed_by_user_id: null,
      confirmed_by_name: '',
      confirmed_at: '',
      revision: 0,
      extension: {
        status: 'none',
        requested_by_user_id: null,
        requested_by_name: '',
        requested_at: '',
        reason: '',
        latest_allowed_utc: '',
        revision: 0,
      },
    },
  };
  const html = renderToStaticMarkup(React.createElement(detail, {
    initialSchedule: schedule,
    viewerDiscordId: '12345',
  }));

  assert.match(html, /Your turn: pick a start/);
  assert.match(html, /Player Two shared availability/);
  assert.match(html, /scheduler-start-grid/);
  assert.match(html, /5:30 am/);

  const legacySchedule = {
    ...schedule,
    web_scheduler: {
      ...schedule.web_scheduler,
      proposed_by_user_id: '67890',
      slots_utc: ['2026-12-22T11:00:00Z', '2026-12-22T13:00:00Z'],
    },
  };
  const legacyHtml = renderToStaticMarkup(React.createElement(detail, {
    initialSchedule: legacySchedule,
    viewerDiscordId: '12345',
  }));
  assert.match(legacyHtml, /Your turn: choose/);
  assert.match(legacyHtml, /Player Two suggested times/);
  assert.equal((legacyHtml.match(/Confirm this time/g) ?? []).length, 2);
  assert.match(legacyHtml, /These times don&#x27;t work/);

  const exactSchedule = {
    ...schedule,
    web_scheduler: {
      ...schedule.web_scheduler,
      proposed_by_user_id: '67890',
      proposed_by_name: 'Player Two',
      slots_utc: ['2026-12-22T11:00:00Z'],
      exact_time_window_owner_id: '12345',
    },
  };
  const exactHtml = renderToStaticMarkup(React.createElement(detail, {
    initialSchedule: exactSchedule,
    viewerDiscordId: '12345',
  }));
  assert.match(exactHtml, /This time doesn&#x27;t work/);
});
