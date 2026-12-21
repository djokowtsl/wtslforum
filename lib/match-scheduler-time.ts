// Shared availability rules for the Forum match scheduler.
//
// Mirrors bot/match_scheduler_availability.py so the browser shows the same
// days, choices, warnings and errors the bot will enforce. The bot is still
// authoritative: everything here is re-validated server-side.
//
// Times are entered as wall-clock times in the player's own IANA timezone
// (detected from the browser, changeable) and sent as UTC instants.
// DST: skipped wall-clock times are never offered; repeated ones resolve to
// their first occurrence.

export const COMFORT_FROM_HOUR = 7;
export const COMFORT_TO_HOUR = 22;
export const PLANNER_DAYS = 3;
export const MAX_WINDOWS_PER_DAY = 3;
export const MAX_WINDOWS = PLANNER_DAYS * MAX_WINDOWS_PER_DAY;
export const MIN_WINDOW_MINUTES = 180;
export const STEP_MINUTES = 30;
export const DAY_MINUTES = 1440;
const MINUTE = 60_000;

export const CITY_ZONES: ReadonlyArray<readonly [string, string]> = [
  ['London · Dublin · Lisbon', 'Europe/London'],
  ['Paris · Madrid · Rome · Berlin', 'Europe/Paris'],
  ['Athens · Helsinki · Bucharest', 'Europe/Athens'],
  ['Istanbul', 'Europe/Istanbul'],
  ['Moscow', 'Europe/Moscow'],
  ['Cairo', 'Africa/Cairo'],
  ['Lagos', 'Africa/Lagos'],
  ['Johannesburg', 'Africa/Johannesburg'],
  ['Nairobi', 'Africa/Nairobi'],
  ['Dubai', 'Asia/Dubai'],
  ['Karachi', 'Asia/Karachi'],
  ['India (Mumbai · Delhi · Kolkata)', 'Asia/Kolkata'],
  ['Dhaka', 'Asia/Dhaka'],
  ['Bangkok · Jakarta', 'Asia/Bangkok'],
  ['Singapore · Manila · Perth', 'Asia/Singapore'],
  ['Tokyo · Seoul', 'Asia/Tokyo'],
  ['Sydney · Melbourne', 'Australia/Sydney'],
  ['Auckland', 'Pacific/Auckland'],
  ['New York · Toronto', 'America/New_York'],
  ['Chicago', 'America/Chicago'],
  ['Denver', 'America/Denver'],
  ['Los Angeles · Vancouver', 'America/Los_Angeles'],
  ['Mexico City', 'America/Mexico_City'],
  ['São Paulo · Buenos Aires', 'America/Sao_Paulo'],
];

export type LocalWindow = { day: string; start: number; end: number };
export type UtcWindow = { start_utc: string; end_utc: string };
export type ComfortStatus = 'ok' | 'partly' | 'outside' | 'unknown';
export type ComfortCheck = {
  status: ComfortStatus;
  comfortable: Array<[Date, Date]>;
};

export const ZONE_ALIASES: Readonly<Record<string, string>> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Rangoon': 'Asia/Yangon',
  'Europe/Kiev': 'Europe/Kyiv',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Pacific/Truk': 'Pacific/Chuuk',
  'Etc/UTC': 'UTC', 'Etc/GMT': 'UTC', GMT: 'UTC', 'Etc/Universal': 'UTC',
};

export function validZone(name: unknown): string | null {
  let text = String(name ?? '').trim();
  if (!text || text.length > 80) return null;
  text = ZONE_ALIASES[text] ?? text;
  if (text !== 'UTC' && (!/^[A-Za-z_]+(\/[A-Za-z0-9_+\-]+)+$/.test(text) || /^(Etc|posix|right|SystemV)\//.test(text))) return null;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: text }).format(0);
    return text;
  } catch {
    return null;
  }
}

export function browserZone(): string {
  try {
    return validZone(Intl.DateTimeFormat().resolvedOptions().timeZone) ?? 'UTC';
  } catch {
    return 'UTC';
  }
}

export function allZones(): string[] {
  const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
  const list = supported ? supported('timeZone') : CITY_ZONES.map(([, zone]) => zone);
  return Array.from(new Set(['UTC', ...list.map((zone) => ZONE_ALIASES[zone] ?? zone)])).sort();
}

export function cityLabel(zone: string): string {
  const found = CITY_ZONES.find(([, key]) => key === zone);
  if (found) return found[0].split(' · ')[0].split(' (')[0];
  if (zone === 'UTC') return 'UTC';
  return zone.split('/').pop()!.replace(/_/g, ' ');
}

type Parts = { year: number; month: number; day: number; hour: number; minute: number; weekday: string };
const partsCache = new Map<string, Intl.DateTimeFormat>();

function wallParts(instant: Date, zone: string): Parts {
  let fmt = partsCache.get(zone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', weekday: 'short',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    });
    partsCache.set(zone, fmt);
  }
  const parts = fmt.formatToParts(instant);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '0';
  return {
    year: Number(get('year')), month: Number(get('month')), day: Number(get('day')),
    hour: Number(get('hour')) % 24, minute: Number(get('minute')), weekday: get('weekday'),
  };
}

export function offsetMinutes(instant: Date, zone: string): number {
  const p = wallParts(instant, zone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  const floored = Math.floor(instant.getTime() / MINUTE) * MINUTE;
  return Math.round((asUtc - floored) / MINUTE);
}

export function zoneSuffix(zone: string): string {
  const label = cityLabel(zone);
  return label === 'UTC' ? 'UTC' : `${label} time`;
}

export function offsetDifferenceText(at: Date, mine: string, theirs: string): string {
  const diff = offsetMinutes(at, theirs) - offsetMinutes(at, mine);
  if (diff === 0) return 'same time as you';
  const abs = Math.abs(diff);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const span = [h ? `${h} hour${h === 1 ? '' : 's'}` : '', m ? `${m} minutes` : ''].filter(Boolean).join(' ');
  return `${span} ${diff > 0 ? 'ahead of' : 'behind'} you`;
}

function parseDay(day: string): [number, number, number] {
  const [y, m, d] = day.split('-').map(Number);
  return [y, m, d];
}

export function addDays(day: string, count: number): string {
  const [y, m, d] = parseDay(day);
  return new Date(Date.UTC(y, m - 1, d + count)).toISOString().slice(0, 10);
}

export function localToUtc(day: string, minutes: number, zone: string): Date | null {
  if (!(minutes >= 0 && minutes <= DAY_MINUTES)) return null;
  if (minutes === DAY_MINUTES) return localToUtc(addDays(day, 1), 0, zone);
  const [y, m, d] = parseDay(day);
  const h = Math.floor(minutes / 60);
  const mi = minutes % 60;
  const naive = Date.UTC(y, m - 1, d, h, mi);
  const offsets = new Set([
    offsetMinutes(new Date(naive - 36 * 3_600_000), zone),
    offsetMinutes(new Date(naive), zone),
    offsetMinutes(new Date(naive + 36 * 3_600_000), zone),
  ]);
  const matches: number[] = [];
  for (const off of offsets) {
    const candidate = naive - off * MINUTE;
    const p = wallParts(new Date(candidate), zone);
    if (p.year === y && p.month === m && p.day === d && p.hour === h && p.minute === mi) matches.push(candidate);
  }
  return matches.length ? new Date(Math.min(...matches)) : null;
}

export function localDayOf(instant: Date, zone: string): string {
  const p = wallParts(instant, zone);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function minutesLabel(minutes: number): string {
  if (minutes === DAY_MINUTES) return 'midnight';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

export function clock(instant: Date, zone: string): string {
  const p = wallParts(instant, zone);
  return minutesLabel(p.hour * 60 + p.minute);
}

export function dayLabel(day: string): string {
  const [y, m, d] = parseDay(day);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })
    .format(new Date(Date.UTC(y, m - 1, d, 12))).replace(',', '');
}

export type PlannerDay = { day: string; label: string; open: boolean; reason: string };

export function endChoices(day: string, start: number, zone: string, latest: Date, step = STEP_MINUTES): number[] {
  const startAt = localToUtc(day, start, zone);
  if (!startAt) return [];
  const result: number[] = [];
  for (let minutes = start + step; minutes <= DAY_MINUTES; minutes += step) {
    const end = localToUtc(day, minutes, zone);
    if (end && end.getTime() - startAt.getTime() >= MIN_WINDOW_MINUTES * MINUTE && end.getTime() <= latest.getTime()) result.push(minutes);
  }
  return result;
}

export function startChoices(day: string, zone: string, now: Date, latest: Date, step = STEP_MINUTES): number[] {
  const result: number[] = [];
  for (let minutes = 0; minutes < DAY_MINUTES; minutes += step) {
    const start = localToUtc(day, minutes, zone);
    if (!start || start.getTime() <= now.getTime()) continue;
    if (endChoices(day, minutes, zone, latest, step).length) result.push(minutes);
  }
  return result;
}

export function plannerDays(zone: string, now: Date, latest: Date, firstDay?: string, days = PLANNER_DAYS): PlannerDay[] {
  const today = localDayOf(now, zone);
  const start = firstDay && firstDay > today ? firstDay : today;
  const result: PlannerDay[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const day = addDays(start, offset);
    const open = startChoices(day, zone, now, latest).length > 0;
    let reason = '';
    if (!open) {
      const dayStart = localToUtc(day, 0, zone) ?? now;
      reason = dayStart.getTime() >= latest.getTime()
        ? 'after the deadline'
        : day === today ? 'too late today for a 3-hour window' : 'no 3-hour window fits before the deadline';
    }
    result.push({ day, label: dayLabel(day), open, reason });
  }
  return result;
}

export type Window = { start: Date; end: Date };

export function windowsFromLocal(entries: LocalWindow[], zone: string): Window[] {
  return entries.map((entry) => {
    if (entry.end <= entry.start) throw new Error(`${dayLabel(entry.day)}: the end time must be after the start time.`);
    const start = localToUtc(entry.day, entry.start, zone);
    const end = localToUtc(entry.day, entry.end, zone);
    if (!start || !end) throw new Error(`${dayLabel(entry.day)}: ${minutesLabel(!start ? entry.start : entry.end)} doesn't exist in your timezone that day (clocks change). Pick another time.`);
    return { start, end };
  });
}

export function validateWindows(windows: Window[], zone: string, now: Date, latest: Date | null): Window[] {
  if (!windows.length) throw new Error('Add at least one availability window.');
  if (windows.length > MAX_WINDOWS) throw new Error(`Share no more than ${MAX_WINDOWS} windows (${MAX_WINDOWS_PER_DAY} a day for ${PLANNER_DAYS} days).`);
  const unique = new Map<string, Window>();
  for (const window of windows) {
    const label = `${dayLabel(localDayOf(window.start, zone))} ${clock(window.start, zone)}`;
    if (window.start.getTime() <= now.getTime()) throw new Error(`${label}: windows must start in the future.`);
    if (window.end.getTime() <= window.start.getTime()) throw new Error(`${label}: the end must be after the start.`);
    if (window.end.getTime() - window.start.getTime() < MIN_WINDOW_MINUTES * MINUTE) throw new Error(`${label}: each window must be at least 3 hours long.`);
    if (latest && window.end.getTime() > latest.getTime()) throw new Error(`${label}: this window ends after the latest allowed time for this match (the draw deadline or approved extension).`);
    unique.set(`${window.start.toISOString()}|${window.end.toISOString()}`, window);
  }
  const ordered = [...unique.values()].sort((a, b) => a.start.getTime() - b.start.getTime() || a.end.getTime() - b.end.getTime());
  for (let i = 1; i < ordered.length; i += 1) {
    if (ordered[i].start.getTime() < ordered[i - 1].end.getTime()) throw new Error(`${dayLabel(localDayOf(ordered[i].start, zone))}: two windows overlap. Make them one longer window instead.`);
  }
  const perDay = new Map<string, number>();
  for (const window of ordered) {
    const day = localDayOf(window.start, zone);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
    if (perDay.get(day)! > MAX_WINDOWS_PER_DAY) throw new Error(`${dayLabel(day)}: up to ${MAX_WINDOWS_PER_DAY} windows a day.`);
  }
  const days = [...perDay.keys()].sort();
  if (days.length && days[days.length - 1] >= addDays(days[0], PLANNER_DAYS)) throw new Error(`Keep your windows within ${PLANNER_DAYS} consecutive days.`);
  return ordered;
}

export function toUtcWindows(windows: Window[]): UtcWindow[] {
  return windows.map((w) => ({ start_utc: w.start.toISOString(), end_utc: w.end.toISOString() }));
}

export function fromUtcWindows(raw: UtcWindow[] | undefined | null): Window[] {
  return (raw ?? [])
    .map((w) => ({ start: new Date(w.start_utc), end: new Date(w.end_utc) }))
    .filter((w) => Number.isFinite(w.start.getTime()) && Number.isFinite(w.end.getTime()) && w.end > w.start)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

export function comfortCheck(window: Window, zone: string | null | undefined, step = 15): ComfortCheck {
  if (!zone || !validZone(zone)) return { status: 'unknown', comfortable: [] };
  const comfortable: Array<[Date, Date]> = [];
  let segStart: Date | null = null;
  let total = 0;
  let good = 0;
  for (let t = window.start.getTime(); t < window.end.getTime(); t += step * MINUTE) {
    const p = wallParts(new Date(t), zone);
    const minutes = p.hour * 60 + p.minute;
    const ok = minutes >= COMFORT_FROM_HOUR * 60 && minutes < COMFORT_TO_HOUR * 60;
    total += 1;
    if (ok) {
      good += 1;
      if (!segStart) segStart = new Date(t);
    } else if (segStart) {
      comfortable.push([segStart, new Date(t)]);
      segStart = null;
    }
  }
  if (segStart) comfortable.push([segStart, window.end]);
  const status: ComfortStatus = good === total ? 'ok' : good === 0 ? 'outside' : 'partly';
  return { status, comfortable };
}

export function windowInZoneText(window: Window, zone: string, withDay = true): string {
  const startDay = localDayOf(window.start, zone);
  const endDay = localDayOf(window.end, zone);
  const endParts = wallParts(window.end, zone);
  const endsAtMidnight = endParts.hour === 0 && endParts.minute === 0 && endDay === addDays(startDay, 1);
  const endText = endsAtMidnight ? 'midnight' : clock(window.end, zone);
  let text = `${clock(window.start, zone)} – ${endText}`;
  if (endDay !== startDay && !endsAtMidnight) text = `${clock(window.start, zone)} – ${dayLabel(endDay)} ${endText}`;
  return `${withDay ? `${dayLabel(startDay)}, ` : ''}${text} ${zoneSuffix(zone)}`;
}

export function comfortSentence(check: ComfortCheck, zone: string, who = 'your opponent'): string {
  if (check.status === 'ok') return `Works for ${who}.`;
  if (check.status === 'outside') return `Early or late for ${who} (outside ${COMFORT_FROM_HOUR}:00–${COMFORT_TO_HOUR}:00).`;
  if (check.status === 'partly') {
    const spans = check.comfortable.map(([a, b]) => `${clock(a, zone)}–${clock(b, zone)}`).join(', ');
    return `Partly early or late for ${who}. Comfortable part: ${spans}.`;
  }
  return '';
}

export function startOptionsInWindow(window: Window, now: Date, latest: Date | null, step = STEP_MINUTES): Date[] {
  const stepMs = step * MINUTE;
  const first = Math.ceil(window.start.getTime() / stepMs) * stepMs;
  const result: Date[] = [];
  for (let t = first; t < window.end.getTime(); t += stepMs) {
    if (t > now.getTime() && (!latest || t <= latest.getTime())) result.push(new Date(t));
  }
  return result;
}
