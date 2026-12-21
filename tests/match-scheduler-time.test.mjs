import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  CITY_ZONES, comfortCheck, comfortSentence, endChoices, localToUtc, offsetDifferenceText,
  plannerDays, startChoices, startOptionsInWindow, validateWindows, validZone,
  windowInZoneText, windowsFromLocal,
} from '../lib/match-scheduler-time.ts';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/availability-parity.json', import.meta.url), 'utf8'));
const iso = (date) => (date ? date.toISOString().replace('.000Z', 'Z') : null);
const NOW = new Date('2026-12-21T08:00:00Z');
const DEADLINE = new Date('2026-12-27T23:59:00Z');

test('local-to-UTC conversions match Python across DST and odd offsets', () => {
  for (const [zone, day, minutes, expected] of fixture.conversions) {
    assert.equal(iso(localToUtc(day, minutes, zone)), expected, `${zone} ${day} ${minutes}`);
  }
});

test('planner preserves previously valid times and opens every day with future time', () => {
  const now = new Date(fixture.now);
  const latest = new Date(fixture.latest);
  for (const expected of fixture.choices) {
    const day = plannerDays(expected.zone, now, latest).find((candidate) => candidate.day === expected.day);
    assert.ok(day, `${expected.zone} ${expected.day}`);
    const starts = startChoices(expected.day, expected.zone, now, latest);
    assert.equal(day.open, starts.length > 0);
    assert.ok(expected.starts.every((minute) => starts.includes(minute)));
    if (!day.open) assert.match(day.reason, /after the deadline|no future time remains/);
  }
});

test('comfort warnings and opponent text match Python', () => {
  for (const item of fixture.comfort) {
    const window = { start: new Date(item.start), end: new Date(item.end) };
    const check = comfortCheck(window, item.zone);
    assert.equal(check.status, item.status, `${item.zone} ${item.start}`);
    assert.deepEqual(check.comfortable.map(([start, end]) => [iso(start), iso(end)]), item.comfortable);
    assert.equal(windowInZoneText(window, item.zone), item.text);
  }
});

test('local wall time converts differently in different timezones', () => {
  assert.equal(iso(localToUtc('2026-12-22', 18 * 60, 'Asia/Kolkata')), '2026-12-22T12:30:00Z');
  assert.equal(iso(localToUtc('2026-12-22', 18 * 60, 'America/Chicago')), '2026-12-23T00:00:00Z');
  assert.equal(offsetDifferenceText(NOW, 'Asia/Kolkata', 'Europe/London'), '5 hours 30 minutes behind you');
});

test('enforces window count, overlap, deadline and date span without a duration minimum', () => {
  const zone = 'Asia/Kolkata';
  const make = (day, start, end) => windowsFromLocal([{ day, start: start * 60, end: end * 60 }], zone)[0];
  const nine = ['2026-12-22', '2026-12-23', '2026-12-24']
    .flatMap((day) => [make(day, 6, 9), make(day, 12, 15), make(day, 18, 21)]);
  assert.equal(validateWindows(nine, zone, NOW, DEADLINE).length, 9);
  assert.throws(() => validateWindows([3, 8, 13, 18].map((start) => make('2026-12-22', start, start + 3)), zone, NOW, DEADLINE), /up to 3 windows a day/);
  assert.equal(validateWindows([make('2026-12-22', 18, 20)], zone, NOW, DEADLINE).length, 1);
  assert.throws(() => validateWindows([make('2026-12-22', 12, 16), make('2026-12-22', 15, 19)], zone, NOW, DEADLINE), /overlap/);
  assert.throws(() => validateWindows([make('2026-12-22', 18, 21)], zone, NOW, new Date('2026-12-22T14:00:00Z')), /latest allowed/);
  assert.throws(() => validateWindows([make('2026-12-22', 18, 21), make('2026-12-25', 18, 21)], zone, NOW, DEADLINE), /3 consecutive days/);
  assert.throws(() => windowsFromLocal([{ day: '2026-03-29', start: 90, end: 300 }], 'Europe/London'), /doesn't exist/);
});

test('the whole future day is available, including midnight and short windows', () => {
  const starts = startChoices('2026-12-22', 'UTC', NOW, DEADLINE);
  assert.equal(starts[0], 0);
  assert.equal(starts.at(-1), 23 * 60 + 30);
  const ends = endChoices('2026-12-22', 0, 'UTC', DEADLINE);
  assert.equal(ends[0], 30);
  const midnightWindow = windowsFromLocal([
    { day: '2026-12-22', start: 0, end: 30 },
  ], 'UTC');
  assert.equal(validateWindows(midnightWindow, 'UTC', NOW, DEADLINE).length, 1);
});

test('end choices skip nonexistent spring-forward times', () => {
  const ends = endChoices('2026-03-29', 0, 'Europe/London', new Date('2026-04-30T00:00:00Z'));
  assert.equal(ends[0], 30);
  assert.ok(!ends.includes(90));
});

test('opponent comfort warning explains the usable portion', () => {
  const window = windowsFromLocal([{ day: '2026-12-22', start: 15 * 60, end: 18 * 60 }], 'Asia/Kolkata')[0];
  const check = comfortCheck(window, 'America/New_York');
  assert.equal(check.status, 'partly');
  assert.equal(comfortSentence(check, 'America/New_York', 'Sid'), 'Partly early or late for Sid. Comfortable part: 7:00 am–7:30 am.');
});

test('start choices stay on half-hour boundaries inside the window', () => {
  const starts = startOptionsInWindow({ start: new Date('2026-12-22T12:10:00Z'), end: new Date('2026-12-22T15:10:00Z') }, NOW, DEADLINE);
  assert.equal(iso(starts[0]), '2026-12-22T12:30:00Z');
  assert.equal(iso(starts.at(-1)), '2026-12-22T15:00:00Z');
});

test('city zones are valid and reject ambiguous abbreviations', () => {
  assert.ok(CITY_ZONES.length <= 24);
  for (const [, zone] of CITY_ZONES) assert.equal(validZone(zone), zone);
  assert.equal(validZone('IST'), null);
  assert.equal(validZone('EST'), null);
  assert.equal(validZone('Asia/Calcutta'), 'Asia/Kolkata');
  assert.equal(validZone('Etc/GMT+5'), null);
});
