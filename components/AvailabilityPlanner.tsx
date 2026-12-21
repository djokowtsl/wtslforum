'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CITY_ZONES, MAX_WINDOWS_PER_DAY, PLANNER_DAYS, addDays, allZones, browserZone, cityLabel,
  comfortCheck, comfortSentence, dayLabel, endChoices, localDayOf, localToUtc, minutesLabel,
  offsetDifferenceText, plannerDays, startChoices, toUtcWindows, validZone, validateWindows,
  windowInZoneText, windowsFromLocal, type LocalWindow, type UtcWindow, type Window,
} from '@/lib/match-scheduler-time';

type Row = { start: number | null; end: number | null };

export type AvailabilityPlannerProps = {
  opponentName: string;
  opponentZone?: string;
  opponentZoneHint?: string;
  initialZone?: string;
  latest: string;
  existing?: UtcWindow[];
  submitLabel: string;
  busy?: boolean;
  onSubmit: (windows: UtcWindow[], zone: string) => Promise<boolean> | boolean;
  onSkip?: () => void;
  onCancel?: () => void;
};

const UNKNOWN = '';

function ZoneSelect({ id, value, onChange, includeUnknown, hint, hintLabel }: {
  id: string; value: string; onChange: (zone: string) => void; includeUnknown?: boolean; hint?: string; hintLabel?: string;
}) {
  const zones = useMemo(() => allZones(), []);
  const cityZones = new Set(CITY_ZONES.map(([, zone]) => zone));
  return (
    <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
      {includeUnknown && <option value={UNKNOWN}>I don&apos;t know (no early/late warnings)</option>}
      {hint && <option value={hint}>{cityLabel(hint)} — {hintLabel}</option>}
      <optgroup label="Cities">
        {CITY_ZONES.filter(([, zone]) => zone !== hint).map(([label, zone]) => <option key={zone} value={zone}>{label}</option>)}
      </optgroup>
      <optgroup label="All timezones">
        {zones.filter((zone) => !cityZones.has(zone) && zone !== hint).map((zone) => <option key={zone} value={zone}>{zone.replace(/_/g, ' ')}</option>)}
      </optgroup>
    </select>
  );
}

function rowsFromExisting(existing: UtcWindow[] | undefined, zone: string): Record<string, Row[]> {
  const result: Record<string, Row[]> = {};
  for (const window of existing ?? []) {
    const start = new Date(window.start_utc);
    const end = new Date(window.end_utc);
    if (!(end > start) || start.getTime() <= Date.now()) continue;
    const day = localDayOf(start, zone);
    const startMin = Math.round((start.getTime() - (localToUtc(day, 0, zone)?.getTime() ?? 0)) / 60_000);
    const endMin = Math.round((end.getTime() - (localToUtc(day, 0, zone)?.getTime() ?? 0)) / 60_000);
    if (startMin < 0 || endMin > 1440) continue;
    (result[day] ??= []).push({ start: startMin, end: endMin });
  }
  return result;
}

export default function AvailabilityPlanner(props: AvailabilityPlannerProps) {
  const { opponentName, latest, submitLabel, busy, onSubmit, onSkip, onCancel } = props;
  const [zone, setZone] = useState(() => validZone(props.initialZone) ?? 'UTC');
  const [opponentGuess, setOpponentGuess] = useState(UNKNOWN);
  const [firstDay, setFirstDay] = useState<string | undefined>(undefined);
  const [rows, setRows] = useState<Record<string, Row[]>>({});
  const [acknowledged, setAcknowledged] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const latestDate = useMemo(() => new Date(latest), [latest]);
  const opponentKnown = validZone(props.opponentZone);
  const opponentZone = opponentKnown ?? validZone(opponentGuess);

  useEffect(() => {
    if (!validZone(props.initialZone)) setZone(browserZone());
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, [props.initialZone]);
  useEffect(() => { setRows(rowsFromExisting(props.existing, zone)); }, [props.existing, zone]);

  const latestOk = Number.isFinite(latestDate.getTime()) && latestDate > now;
  const days = latestOk ? plannerDays(zone, now, latestDate, firstDay) : [];
  const today = localDayOf(now, zone);
  const lastAllowedDay = latestOk ? localDayOf(latestDate, zone) : today;
  const firstDayOptions: string[] = [];
  for (let day = today; day <= lastAllowedDay && firstDayOptions.length < 30; day = addDays(day, 1)) firstDayOptions.push(day);

  const entries: LocalWindow[] = [];
  const rowErrors: string[] = [];
  for (const d of days) {
    for (const row of rows[d.day] ?? []) {
      if (row.start == null || row.end == null) continue;
      entries.push({ day: d.day, start: row.start, end: row.end });
    }
  }
  let windows: Window[] = [];
  let error = '';
  try {
    windows = entries.length ? validateWindows(windowsFromLocal(entries, zone), zone, now, latestDate) : [];
  } catch (reason) {
    error = reason instanceof Error ? reason.message : 'Check your windows.';
  }
  const incomplete = days.some((d) => (rows[d.day] ?? []).some((row) => row.start == null || row.end == null));
  const flagged = opponentZone ? windows.filter((w) => comfortCheck(w, opponentZone).status !== 'ok') : [];
  if (incomplete) rowErrors.push('Finish or remove the window you started.');

  function update(day: string, index: number, patch: Partial<Row>) {
    setAcknowledged(false);
    setRows((current) => {
      const list = [...(current[day] ?? [])];
      const next = { ...list[index], ...patch };
      if ('start' in patch) {
        const ends = next.start == null ? [] : endChoices(day, next.start, zone, latestDate);
        if (next.end == null || !ends.includes(next.end)) next.end = ends.length ? ends[0] : null;
      }
      list[index] = next;
      return { ...current, [day]: list };
    });
  }
  function addRow(day: string) {
    setAcknowledged(false);
    setRows((current) => ({ ...current, [day]: [...(current[day] ?? []), { start: null, end: null }] }));
  }
  function removeRow(day: string, index: number) {
    setAcknowledged(false);
    setRows((current) => ({ ...current, [day]: (current[day] ?? []).filter((_, i) => i !== index) }));
  }
  async function submit() {
    if (error || incomplete || !windows.length || (flagged.length && !acknowledged)) return;
    await onSubmit(toUtcWindows(windows), zone);
  }

  const sourceNote = opponentKnown
    ? `set by ${opponentName}`
    : opponentZone
      ? (opponentZone === validZone(props.opponentZoneHint) ? 'from their profile country — may be off' : 'your guess — not saved')
      : '';

  return (
    <div className="scheduler-planner">
      <div className="scheduler-planner-zones">
        <label htmlFor="planner-my-zone">Your timezone
          <ZoneSelect id="planner-my-zone" value={zone} onChange={(value) => { setZone(value); setRows({}); }} />
          <small>Detected from your browser. Enter times in your own time.</small>
        </label>
        <label htmlFor="planner-their-zone">{opponentName}&apos;s timezone
          {opponentKnown ? (
            <div className="scheduler-zone-fixed">{cityLabel(opponentKnown)} <small>({opponentKnown}, {sourceNote})</small></div>
          ) : (
            <ZoneSelect id="planner-their-zone" value={opponentGuess} onChange={setOpponentGuess} includeUnknown
              hint={validZone(props.opponentZoneHint) ?? undefined} hintLabel={`from ${opponentName}'s profile country (may be off)`} />
          )}
          <small>
            {opponentZone
              ? `${opponentName} is ${offsetDifferenceText(now, zone, opponentZone)}${opponentKnown ? '' : ` (${sourceNote})`}.`
              : `${opponentName} hasn't set a timezone. They'll still see your times in their own time; only the early/late warnings are off.`}
          </small>
        </label>
        <label htmlFor="planner-first-day">First day
          <select id="planner-first-day" value={firstDay ?? today} onChange={(event) => { setFirstDay(event.target.value); setRows({}); }} disabled={!latestOk}>
            {firstDayOptions.map((day) => <option key={day} value={day}>{day === today ? `Today, ${dayLabel(day)}` : dayLabel(day)}</option>)}
          </select>
          <small>Shows {PLANNER_DAYS} days from here.</small>
        </label>
      </div>

      {!latestOk && <p className="scheduler-error" role="alert">There is no open time window for this match. Request an extension first.</p>}
      <div className="scheduler-planner-days">
        {days.map((d) => {
          const list = rows[d.day] ?? [];
          const starts = d.open ? startChoices(d.day, zone, now, latestDate) : [];
          return (
            <section key={d.day} className={`scheduler-day ${d.open ? '' : 'scheduler-day--closed'}`} aria-label={d.label}>
              <header><strong>{d.label}</strong><span>{list.length}/{MAX_WINDOWS_PER_DAY}</span></header>
              {!d.open && <p className="muted">Closed — {d.reason}.</p>}
              {list.map((row, index) => {
                const ends = row.start == null ? [] : endChoices(d.day, row.start, zone, latestDate);
                const start = row.start == null ? null : localToUtc(d.day, row.start, zone);
                const end = row.end == null ? null : localToUtc(d.day, row.end, zone);
                const window = start && end ? { start, end } : null;
                const check = window && opponentZone ? comfortCheck(window, opponentZone) : null;
                return (
                  <div className="scheduler-window-row" key={index}>
                    <div className="scheduler-window-inputs">
                      <label>From
                        <select value={row.start ?? ''} onChange={(event) => update(d.day, index, { start: event.target.value === '' ? null : Number(event.target.value) })}>
                          <option value="">Select</option>
                          {starts.map((m) => <option key={m} value={m}>{minutesLabel(m)}</option>)}
                        </select>
                      </label>
                      <label>To
                        <select value={row.end ?? ''} disabled={row.start == null} onChange={(event) => update(d.day, index, { end: event.target.value === '' ? null : Number(event.target.value) })}>
                          <option value="">Select</option>
                          {ends.map((m) => <option key={m} value={m}>{minutesLabel(m)}</option>)}
                        </select>
                      </label>
                      <button className="btn btn-ghost btn-sm" type="button" aria-label={`Remove window ${index + 1} on ${d.label}`} onClick={() => removeRow(d.day, index)}>Remove</button>
                    </div>
                    {window && (
                      <p className={`scheduler-check scheduler-check--${check?.status ?? 'unknown'}`} role="status">
                        {opponentZone
                          ? <>For {opponentName}: <strong>{windowInZoneText(window, opponentZone)}</strong>. {comfortSentence(check!, opponentZone, opponentName)}</>
                          : <>{opponentName} will see this in their own timezone.</>}
                      </p>
                    )}
                  </div>
                );
              })}
              {d.open && list.length < MAX_WINDOWS_PER_DAY && (
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => addRow(d.day)}>
                  {list.length ? 'Add another window' : 'Add a window'}
                </button>
              )}
            </section>
          );
        })}
      </div>
      <p className="muted scheduler-planner-rules">
        Choose times across the full day, 00:00–24:00. Windows may be shorter than 3 hours;
        please provide at least 3 hours on one day of the round so admins can adjudicate if the match cannot be played.
        Up to {MAX_WINDOWS_PER_DAY} windows per day.
        {latestOk && <> Latest allowed end: {new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: zone }).format(latestDate)} your time.</>}
      </p>
      {(error || rowErrors[0]) && <p className="scheduler-error" role="alert">{error || rowErrors[0]}</p>}
      {flagged.length > 0 && !error && (
        <label className="scheduler-ack">
          <input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} />
          <span>{flagged.length === 1 ? '1 window is' : `${flagged.length} windows are`} early or late for {opponentName}. Share anyway.</span>
        </label>
      )}
      <div className="scheduler-action-row">
        <button className="btn btn-primary" type="button" onClick={() => void submit()}
          disabled={busy || !windows.length || Boolean(error) || incomplete || (flagged.length > 0 && !acknowledged)}>
          {busy ? 'Saving…' : `${submitLabel}${windows.length ? ` (${windows.length})` : ''}`}
        </button>
        {onSkip && <button className="btn btn-ghost" type="button" onClick={onSkip} disabled={busy}>Skip for now</button>}
        {onCancel && <button className="btn btn-ghost" type="button" onClick={onCancel} disabled={busy}>Cancel</button>}
      </div>
    </div>
  );
}
