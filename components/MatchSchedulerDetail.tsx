'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import AvailabilityPlanner from '@/components/AvailabilityPlanner';
import type { CoreMatchSchedulerRecord } from '@/lib/wtsl-core';
import {
  browserZone, cityLabel, clock, comfortCheck, comfortSentence, fromUtcWindows,
  startOptionsInWindow, validZone, windowInZoneText, type UtcWindow, type Window,
} from '@/lib/match-scheduler-time';

type Props = { initialSchedule: CoreMatchSchedulerRecord; viewerDiscordId: string; readOnly?: boolean };

function closedStatus(status: string) {
  return ['closed', 'complete', 'completed', 'settled', 'cancelled', 'canceled', 'forfeit'].includes(status.toLowerCase());
}

function displayTime(value: string, timezone?: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || 'Not set';
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
    ...(timezone ? { timeZone: timezone } : {}),
  }).format(date);
}

function shortTime(value: Date | string, zone: string) {
  const date = typeof value === 'string' ? new Date(value) : value;
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric',
    minute: '2-digit', hour12: true, timeZone: zone,
  }).format(date).replace(',', '');
}

function WindowList({ windows, ownerZone, otherZone, otherName, emptyText }: {
  windows: Window[]; ownerZone: string; otherZone: string | null; otherName: string; emptyText: string;
}) {
  if (!windows.length) return <p className="muted">{emptyText}</p>;
  return (
    <ul className="scheduler-window-list">
      {windows.map((window) => {
        const check = otherZone ? comfortCheck(window, otherZone) : null;
        return (
          <li key={window.start.toISOString()}>
            <strong>{windowInZoneText(window, ownerZone)}</strong>
            {otherZone && otherZone !== ownerZone && (
              <span className={`scheduler-check scheduler-check--${check!.status}`}>
                {otherName}: {windowInZoneText(window, otherZone)}. {comfortSentence(check!, otherZone, otherName)}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function MatchSchedulerDetail({
  initialSchedule,
  viewerDiscordId,
  readOnly = false,
}: Props) {
  const router = useRouter();
  const [schedule, setSchedule] = useState(initialSchedule);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [detectedZone, setDetectedZone] = useState('UTC');
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [decliningProposal, setDecliningProposal] = useState(false);
  const [selectedStart, setSelectedStart] = useState<string | null>(null);
  const [extensionReason, setExtensionReason] = useState('');
  const [extensionFormOpen, setExtensionFormOpen] = useState(false);

  const web = schedule.web_scheduler;
  const extension = web.extension;
  const closed = closedStatus(schedule.status);
  const participants = schedule.participants ?? [];
  const me = participants.find((participant) => participant.user_id === viewerDiscordId);
  const opponent = participants.find((participant) => participant.user_id && participant.user_id !== viewerDiscordId);
  const opponentName = opponent?.name || 'Your opponent';
  const myZone = validZone(me?.timezone) ?? detectedZone;
  const opponentZone = readOnly ? null : validZone(opponent?.timezone);
  const byUser = web.availability_by_user ?? {};
  const myWindows = useMemo(
    () => fromUtcWindows(byUser[viewerDiscordId]?.windows),
    [byUser, viewerDiscordId],
  );
  const theirWindows = useMemo(
    () => fromUtcWindows(opponent?.user_id ? byUser[opponent.user_id]?.windows : []),
    [byUser, opponent?.user_id],
  );
  const extensionActive = ['negotiating', 'renegotiating'].includes(extension.status);
  const latestAllowed = extensionActive ? extension.latest_allowed_utc : schedule.deadline;
  const latestDate = latestAllowed ? new Date(latestAllowed) : null;
  const windowOpen = Boolean(latestDate && Number.isFinite(latestDate.getTime()) && latestDate.getTime() > Date.now());
  const canRequestExtension = !readOnly && !closed && web.status !== 'confirmed'
    && !extensionActive && extension.status !== 'agreed';
  const exactSlot = web.slots_utc.length === 1 ? web.slots_utc[0] : '';
  const legacySlots = web.slots_utc.length > 1 ? web.slots_utc : [];
  const iSuggested = Boolean(exactSlot) && web.proposed_by_user_id === viewerDiscordId;
  const iSuggestedLegacy = legacySlots.length > 0 && web.proposed_by_user_id === viewerDiscordId;
  const canConfirmLegacy = !readOnly && legacySlots.length > 0 && !iSuggestedLegacy;
  const canConfirmExact = !readOnly && Boolean(exactSlot) && !iSuggested
    && (!web.exact_time_window_owner_id || web.exact_time_window_owner_id === viewerDiscordId);
  const canDeclineProposal = !readOnly && !closed && web.status !== 'confirmed'
    && web.slots_utc.length > 0 && Boolean(web.proposed_by_user_id)
    && web.proposed_by_user_id !== viewerDiscordId;

  useEffect(() => {
    const zone = browserZone();
    setDetectedZone(zone);
    if (!readOnly && !closed && me && !validZone(me.timezone)) {
      void fetch('/api/match-scheduler', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'set_timezone',
          schedule_id: schedule.schedule_id,
          timezone: zone,
        }),
      }).then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (response.ok && result.schedule) setSchedule(result.schedule as CoreMatchSchedulerRecord);
      }).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schedule.schedule_id]);

  useEffect(() => {
    if (readOnly) return;
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const response = await fetch(
          `/api/match-scheduler?schedule_id=${encodeURIComponent(schedule.schedule_id)}`,
          { cache: 'no-store' },
        );
        if (!response.ok) return;
        const result = await response.json() as { schedule?: CoreMatchSchedulerRecord };
        if (active && result.schedule) {
          setSchedule((current) => {
            const next = result.schedule!;
            if (next.web_scheduler.revision < current.web_scheduler.revision && next.status === current.status) return current;
            return next;
          });
        }
      } catch {
        // Keep the last data visible when a background refresh fails.
      } finally {
        pending = false;
      }
    };
    const interval = window.setInterval(() => void refresh(), 15_000);
    return () => { active = false; window.clearInterval(interval); };
  }, [readOnly, schedule.schedule_id]);

  async function sendAction(body: Record<string, unknown>) {
    if (readOnly) {
      setError('This staff schedule view is read-only.');
      return false;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/match-scheduler', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || result.message || 'That update could not be saved.');
      if (result.schedule) setSchedule(result.schedule as CoreMatchSchedulerRecord);
      setNotice(result.message || 'Schedule updated.');
      router.refresh();
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The scheduler is temporarily unavailable.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function shareWindows(windows: UtcWindow[], zone: string) {
    const saved = await sendAction({
      action: decliningProposal ? 'decline_and_propose' : 'propose',
      schedule_id: schedule.schedule_id,
      windows,
      timezone: zone,
    });
    if (saved) {
      setPlannerOpen(false);
      setDecliningProposal(false);
    }
    return saved;
  }

  function openCounterAvailability() {
    setDecliningProposal(true);
    setPlannerOpen(true);
  }

  async function sendStart() {
    if (!selectedStart) return;
    const saved = await sendAction({
      action: 'propose_exact_time',
      schedule_id: schedule.schedule_id,
      slot_utc: selectedStart,
      timezone: myZone,
    });
    if (saved) setSelectedStart(null);
  }

  async function requestExtension(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = extensionReason.trim();
    if (reason.length < 10) {
      setError('Explain why you need more time in at least 10 characters.');
      return;
    }
    const saved = await sendAction({ action: 'request_extension', schedule_id: schedule.schedule_id, reason });
    if (saved) {
      setExtensionReason('');
      setExtensionFormOpen(false);
    }
  }

  const nextStep = readOnly || closed ? '' : web.status === 'confirmed' ? ''
    : canConfirmExact ? `${opponentName} picked a start time. Confirm it below or decline it and share availability.`
      : canConfirmLegacy ? `${opponentName} has earlier suggested times. Choose one to confirm or decline them and share availability.`
        : iSuggestedLegacy ? `Waiting for ${opponentName} to choose one of the earlier suggested times.`
      : iSuggested ? `Waiting for ${opponentName} to confirm the start time you picked.`
        : theirWindows.length ? `${opponentName} shared availability. Pick a start time inside one of their windows.`
          : myWindows.length ? `Waiting for ${opponentName} to pick a start inside your windows (or share theirs).`
            : 'Share when you can play. Your opponent picks a start, you confirm.';

  const statusLabel = closed ? 'Schedule closed'
    : extension.status === 'agreed' ? 'Extension agreed'
      : web.status === 'confirmed' ? 'Time confirmed'
        : canConfirmExact ? 'Your turn: confirm'
          : canConfirmLegacy ? 'Your turn: choose'
          : theirWindows.length && !iSuggested ? 'Your turn: pick a start'
            : 'Waiting';

  const initialWindows = fromUtcWindows(schedule.availability.windows);

  return (
    <main className="scheduler-page">
      <div className="scheduler-action-row" style={{ marginBottom: 18 }}>
        <Link className="scheduler-inline-link" href={readOnly ? '/admin/match-scheduler' : '/match-scheduler'}>
          {readOnly ? 'Back to schedule list' : 'Back to your matches'}
        </Link>
        <span className={`scheduler-pill ${closed ? '' : web.status === 'confirmed' ? 'scheduler-pill--confirmed' : 'scheduler-pill--pending'}`}>
          {statusLabel}
        </span>
      </div>
      {readOnly && (
        <div className="scheduler-intro" role="status" style={{ marginBottom: 18 }}>
          <strong>Read-only staff view</strong>
          You can review schedule details here. Only the two participants can propose or confirm a time.
        </div>
      )}
      <div className="scheduler-detail-layout">
        <section className="scheduler-detail-card" aria-labelledby="schedule-title">
          <div className="scheduler-match-meta"><span>{schedule.tournament}</span><span aria-hidden="true">·</span><span className="scheduler-round">{schedule.round}</span></div>
          <h2 className="scheduler-detail-title" id="schedule-title">Match time</h2>
          <div className="scheduler-detail-opponents">{schedule.players.map((player) => <span className="scheduler-pill" key={player}>{player}</span>)}</div>
          <div className="scheduler-detail-facts">
            <div><small>Latest allowed (your time)</small><strong>{latestAllowed ? displayTime(latestAllowed, myZone) : 'Not set'}</strong></div>
            <div><small>Your timezone</small><strong>{cityLabel(myZone)} <span className="muted">({myZone})</span></strong></div>
          </div>
          {schedule.draw_url && <p><a className="scheduler-inline-link" href={schedule.draw_url} target="_blank" rel="noreferrer">Open official draw</a></p>}

          {nextStep && <div className="scheduler-next-step" role="status"><strong>Next step</strong>{nextStep}</div>}
          {error && <p className="scheduler-error" role="alert">{error}</p>}
          {notice && <p className="scheduler-intro" role="status">{notice}</p>}

          {readOnly && (
            <div className="scheduler-step">
              <h3>Initial availability</h3>
              <p className="muted">
                {schedule.availability.submitted_by_name || 'The requester'}
                {schedule.availability.timezone ? ` · ${cityLabel(validZone(schedule.availability.timezone) ?? 'UTC')} time` : ''}
              </p>
              <WindowList
                windows={initialWindows}
                ownerZone={validZone(schedule.availability.timezone) ?? 'UTC'}
                otherZone={null}
                otherName=""
                emptyText="None Provided"
              />
              <h3 style={{ marginTop: 18 }}>Shared availability</h3>
              {Object.entries(byUser).map(([key, proposal]) => {
                const zone = validZone(proposal.timezone) ?? 'UTC';
                return (
                  <div key={key} style={{ marginTop: 12 }}>
                    <strong>{proposal.submitted_by_name || 'A participant'}</strong>
                    <WindowList
                      windows={fromUtcWindows(proposal.windows)}
                      ownerZone={zone}
                      otherZone={null}
                      otherName=""
                      emptyText="No windows shared."
                    />
                  </div>
                );
              })}
              {(web.declined_proposals ?? []).length > 0 && (
                <>
                  <h3 style={{ marginTop: 18 }}>Declined proposed times</h3>
                  <ul className="scheduler-window-list">
                    {(web.declined_proposals ?? []).slice().reverse().map((declined, index) => (
                      <li key={`${declined.declined_at}-${index}`}>
                        <strong>
                          {declined.declined_by_name || 'A player'} declined times from {declined.proposed_by_name || 'their opponent'}
                        </strong>
                        <span className="muted">
                          {declined.declined_at ? ` · ${displayTime(declined.declined_at, 'UTC')} UTC` : ''}
                        </span>
                        {declined.slots_utc.length > 0 && (
                          <span className="muted">
                            {' '}Options: {declined.slots_utc.map((slot) => displayTime(slot, 'UTC')).join('; ')} UTC
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          {!readOnly && !closed && extensionActive && (
            <div className="scheduler-intro" role="status" style={{ marginTop: 16 }}>
              <strong>{extension.status === 'renegotiating' ? 'Admins set a revised latest time' : 'Extension request open'}</strong>
              {extension.latest_allowed_utc
                ? <> Agree a time by {displayTime(extension.latest_allowed_utc, myZone)}. Admin approval is not required, but admins may reject the extension.</>
                : <> Admins need to set a latest time before outside-deadline options can be shared.</>}
              {extension.reason && <p><strong>Reason:</strong> {extension.reason}</p>}
            </div>
          )}
          {!readOnly && !closed && extension.status === 'agreed' && (
            <div className="scheduler-intro" role="status" style={{ marginTop: 16 }}>
              Players agreed to an outside-deadline time. Admins have been notified and may reject it outright or set a revised latest time.
            </div>
          )}
          {!readOnly && !closed && extension.status === 'rejected' && (
            <div className="scheduler-error" role="status" style={{ marginTop: 16 }}>
              An admin rejected the extension outright. Times beyond the draw deadline are unavailable unless a new extension request is submitted.
            </div>
          )}
          {!readOnly && !closed && extension.status === 'withdrawn' && (
            <div className="scheduler-intro" role="status" style={{ marginTop: 16 }}>
              The extension request was withdrawn after the players agreed a time within the draw deadline.
            </div>
          )}

          {closed ? (
            <div className="scheduler-empty" style={{ marginTop: 18 }}><strong>This schedule is closed</strong>Time changes are no longer available here. Continue any follow-up in the private Discord conversation.</div>
          ) : web.status === 'confirmed' ? (
            <div className="scheduler-confirmed" style={{ marginTop: 18 }}>
              <small>Match time confirmed</small>
              <strong>{displayTime(web.confirmed_slot_utc, myZone)}</strong>
              {!readOnly && opponentZone && opponentZone !== myZone && <span>{opponentName}: {shortTime(web.confirmed_slot_utc, opponentZone)} ({cityLabel(opponentZone)} time)</span>}
              <p className="muted">Confirmed by {web.confirmed_by_name || 'a participant'}.</p>
            </div>
          ) : (
            <>
              {legacySlots.length > 0 && (
                <div className={`scheduler-step ${canConfirmLegacy ? 'scheduler-step--active' : ''}`}>
                  <h3>{readOnly ? 'Earlier suggested times' : canConfirmLegacy ? `${opponentName} suggested times` : 'Earlier suggested times'}</h3>
                  {legacySlots.map((slot) => (
                    <div key={slot} className="scheduler-their-window">
                      <div>
                        <p className="scheduler-big-time">{shortTime(slot, myZone)} <span className="muted">your time</span></p>
                        {!readOnly && opponentZone && opponentZone !== myZone && <p className="muted">{opponentName}: {shortTime(slot, opponentZone)} ({cityLabel(opponentZone)} time)</p>}
                      </div>
                      {canConfirmLegacy && (
                        <button className="btn btn-primary" type="button" disabled={busy}
                          onClick={() => void sendAction({ action: 'confirm', schedule_id: schedule.schedule_id, slot_utc: slot })}>
                          {busy ? 'Confirming…' : 'Confirm this time'}
                        </button>
                      )}
                    </div>
                  ))}
                  {!readOnly && iSuggestedLegacy && <p className="muted">{opponentName} can choose one of these times or share availability.</p>}
                  {canDeclineProposal && (
                    <button className="btn btn-ghost btn-sm" type="button" disabled={busy}
                      onClick={openCounterAvailability}>
                      These times don&apos;t work — decline and share availability
                    </button>
                  )}
                </div>
              )}

              {exactSlot && (
                <div className={`scheduler-step ${canConfirmExact ? 'scheduler-step--active' : ''}`}>
                  <h3>{readOnly ? 'Suggested start time' : canConfirmExact ? `${opponentName} picked a start time` : 'Start time you picked'}</h3>
                  {(readOnly ? web.slots_utc : [exactSlot]).filter(Boolean).map((slot) => (
                    <div key={slot}>
                      <p className="scheduler-big-time">{shortTime(slot, myZone)} <span className="muted">your time</span></p>
                      {!readOnly && opponentZone && opponentZone !== myZone && <p className="muted">{opponentName}: {shortTime(slot, opponentZone)} ({cityLabel(opponentZone)} time)</p>}
                      {canConfirmExact ? (
                        <button className="btn btn-primary" type="button" disabled={busy}
                          onClick={() => void sendAction({ action: 'confirm', schedule_id: schedule.schedule_id, slot_utc: slot })}>
                          {busy ? 'Confirming…' : 'Confirm this time'}
                        </button>
                      ) : !readOnly && <p className="muted">{opponentName} can confirm it here or with one tap in Discord.</p>}
                      {canDeclineProposal && (
                        <button className="btn btn-ghost btn-sm" type="button" disabled={busy}
                          onClick={openCounterAvailability}>
                          This time doesn&apos;t work — decline and share availability
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {!readOnly && (
                <>
                  <div className="scheduler-step">
                    <h3>{opponentName}&apos;s availability</h3>
                    {theirWindows.length > 0 && !iSuggested && <p className="muted">Shown in your time. Tap a start inside one of the windows.</p>}
                    {theirWindows.length === 0 && <p className="muted">{opponentName} hasn&apos;t shared availability yet. Share yours below and they can pick from it.</p>}
                    {theirWindows.map((window) => {
                      const starts = startOptionsInWindow(window, new Date(), latestDate);
                      return (
                        <div className="scheduler-their-window" key={window.start.toISOString()}>
                          <div>
                            <strong>{windowInZoneText(window, myZone)}</strong>
                            {opponentZone && opponentZone !== myZone && <span className="muted"> · {opponentName}: {windowInZoneText(window, opponentZone, false)}</span>}
                          </div>
                          {!iSuggested && starts.length > 0 && (
                            <div className="scheduler-start-grid" role="group" aria-label={`Start times in ${windowInZoneText(window, myZone)}`}>
                              {starts.map((start) => {
                                const value = start.toISOString();
                                return (
                                  <button key={value} type="button" aria-pressed={selectedStart === value}
                                    className={`scheduler-chip ${selectedStart === value ? 'scheduler-chip--on' : ''}`}
                                    onClick={() => setSelectedStart(selectedStart === value ? null : value)}>
                                    {clock(start, myZone)}
                                    {opponentZone && opponentZone !== myZone && <small>{clock(start, opponentZone)} theirs</small>}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          {!starts.length && <p className="muted">This window has passed.</p>}
                        </div>
                      );
                    })}
                    {selectedStart && (
                      <div className="scheduler-action-row" style={{ marginTop: 12 }}>
                        <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void sendStart()}>
                          {busy ? 'Sending…' : `Send ${shortTime(selectedStart, myZone)}`}
                        </button>
                        <span className="muted">{opponentName} confirms with one tap.</span>
                      </div>
                    )}
                  </div>

                  <div className="scheduler-step">
                    <div className="scheduler-step-head">
                      <h3>Your availability</h3>
                      {!plannerOpen && (
                        <button className="btn btn-ghost btn-sm" type="button" disabled={!windowOpen} onClick={() => setPlannerOpen(true)}>
                         {myWindows.length ? 'Update availability' : 'Share availability'}
                        </button>
                      )}
                    </div>
                    {!plannerOpen && (
                      <WindowList windows={myWindows} ownerZone={myZone} otherZone={opponentZone} otherName={opponentName}
                        emptyText="You haven't shared any windows yet." />
                    )}
                    {plannerOpen && latestAllowed && (
                      <AvailabilityPlanner
                        opponentName={opponentName}
                        opponentZone={opponentZone ?? ''}
                        opponentZoneHint={opponent?.zone_hint}
                        initialZone={myZone}
                        latest={latestAllowed}
                        existing={byUser[viewerDiscordId]?.windows}
                        submitLabel={decliningProposal ? 'Decline times and share availability' : 'Share availability'}
                        busy={busy}
                        onSubmit={shareWindows}
                        onCancel={() => { setPlannerOpen(false); setDecliningProposal(false); }}
                      />
                    )}
                    {!windowOpen && <p className="muted">The deadline has passed. Request an extension to open a new window.</p>}
                  </div>

                  {canRequestExtension && (
                    <div className="scheduler-step">
                      <div className="scheduler-step-head">
                        <h3>Need more time?</h3>
                        <button className="btn btn-ghost btn-sm" type="button" aria-expanded={extensionFormOpen} onClick={() => setExtensionFormOpen((open) => !open)}>
                          {extensionFormOpen ? 'Cancel' : 'Request extension'}
                        </button>
                      </div>
                      {extensionFormOpen && (
                        <form className="scheduler-form" onSubmit={requestExtension}>
                          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                            The usual extension window ends two days after the draw deadline. You can agree a time without waiting for approval; admins are notified and may reject the extension.
                          </p>
                          <label>Reason for the extension
                            <textarea value={extensionReason} onChange={(event) => setExtensionReason(event.target.value)} minLength={10} maxLength={500} required rows={3} placeholder="Explain why you need more time" />
                          </label>
                          <div className="scheduler-action-row">
                            <button className="btn btn-ghost" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Request extension'}</button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </section>

        <aside className="scheduler-stack">
          <div className="scheduler-discord-note">
            <strong>{readOnly ? 'Staff review' : 'Same schedule in Discord'}</strong>
            {readOnly
              ? 'This page displays shared schedule details. Player actions remain limited to the participants.'
              : 'Everything here is also in your private Discord thread, with the same buttons: Share availability, Pick a start time, Confirm. This page updates by itself.'}
            {schedule.thread_url && <p><a className="scheduler-inline-link" href={schedule.thread_url} target="_blank" rel="noreferrer">Open private Discord thread</a></p>}
          </div>
          <div className="scheduler-detail-card">
            <div className="scheduler-heading"><div><h2>{readOnly ? 'Players' : 'Players'}</h2><p>Only these players can coordinate this match.</p></div></div>
            {participants.length > 0
              ? participants.map((participant) => (
                <div className="scheduler-player" key={participant.user_id ?? participant.name}>
                  <div><strong>{participant.name}</strong><div className="muted">{validZone(participant.timezone) ? `${cityLabel(participant.timezone)} time` : 'Timezone not set yet'}</div></div>
                  {!readOnly && <span className="scheduler-pill">{participant.user_id === viewerDiscordId ? 'You' : 'Opponent'}</span>}
                </div>
              ))
              : schedule.players.map((player, index) => (
                <div className="scheduler-player" key={player}>
                  <div><strong>{player}</strong></div>
                  <span className="scheduler-pill">Player {index + 1}</span>
                </div>
              ))}
          </div>
        </aside>
      </div>
    </main>
  );
}
