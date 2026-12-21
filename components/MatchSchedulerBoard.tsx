'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import AvailabilityPlanner from '@/components/AvailabilityPlanner';
import type { CoreMatchSchedulerOpenMatch, CoreMatchSchedulerRecord, CoreMatchSchedulerState } from '@/lib/wtsl-core';
import type { UtcWindow } from '@/lib/match-scheduler-time';

type Props = { state: CoreMatchSchedulerState; highlightedTournament?: string; highlightedMatch?: string };

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function MatchCard({ match, highlighted }: { match: CoreMatchSchedulerOpenMatch; highlighted: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [plannerOpen, setPlannerOpen] = useState(false);
  const schedule = match.schedule;

  async function createSchedule(windows: UtcWindow[], zone: string) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/match-scheduler', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          tournament_id: match.tournament_id,
          match_id: match.match_id,
          availability_timezone: zone,
          availability_windows: windows,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || result.message || 'Could not open a schedule. Try again.');
      if (result.schedule?.schedule_id) {
        router.push(`/match-scheduler/${encodeURIComponent(result.schedule.schedule_id)}`);
        return true;
      }
      router.refresh();
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The scheduler is temporarily unavailable.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="scheduler-match" id={highlighted ? 'selected-match' : undefined}>
      <div className="scheduler-match-main">
        <div className="scheduler-match-meta">
          <span>{match.tournament}</span><span aria-hidden="true">·</span><span className="scheduler-round">{match.round}</span>
          {highlighted && <span className="scheduler-pill scheduler-pill--pending">Selected from Discord</span>}
        </div>
        <h3>{match.players.join('  vs  ')}</h3>
        <div className="scheduler-match-sub">Official draw match · match {match.match_id} · deadline {dateLabel(match.deadline)}</div>
        {error && <p className="scheduler-error" role="alert">{error}</p>}
      </div>
      <div className="scheduler-match-actions">
        {match.opponent_verified && <span className="scheduler-pill scheduler-pill--verified">Both verified</span>}
        {!match.opponent_verified && <span className="scheduler-pill">Opponent verification pending</span>}
        {schedule ? (
          <Link className="btn btn-primary btn-sm" href={`/match-scheduler/${encodeURIComponent(schedule.schedule_id)}`}>
            Open schedule
          </Link>
        ) : (
          <button
            className="btn btn-primary btn-sm"
            type="button"
            onClick={() => { setError(''); setPlannerOpen(true); }}
            disabled={busy || !match.opponent_verified || plannerOpen}
          >
            {match.opponent_verified ? 'Schedule this match' : 'Waiting for verification'}
          </button>
        )}
        {match.draw_url && <a className="btn btn-ghost btn-sm" href={match.draw_url} target="_blank" rel="noreferrer">View draw</a>}
      </div>
      {!schedule && plannerOpen && (
        <div className="scheduler-form scheduler-availability-prompt">
          <div>
            <strong>When can you play?</strong>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
              Optional, but it&apos;s the quickest way to agree a time: {match.opponent_name || 'your opponent'} can pick a start inside your windows with one tap.
              Please provide at least 3 hours on one day of the round so admins can adjudicate if the match cannot be played; shorter windows are accepted.
            </p>
          </div>
          <AvailabilityPlanner
            opponentName={match.opponent_name || 'your opponent'}
            opponentZone={match.opponent_timezone}
            opponentZoneHint={match.opponent_zone_hint}
            latest={match.deadline}
            submitLabel="Open schedule and share"
            busy={busy}
            onSubmit={createSchedule}
            onSkip={() => void createSchedule([], '')}
            onCancel={() => setPlannerOpen(false)}
          />
        </div>
      )}
    </article>
  );
}

function ScheduleCard({ schedule }: { schedule: CoreMatchSchedulerRecord }) {
  const web = schedule.web_scheduler;
  const extension = web.extension;
  const closed = ['closed', 'complete', 'completed', 'settled', 'cancelled', 'canceled', 'forfeit'].includes(schedule.status.toLowerCase());
  const summary = closed
    ? 'Schedule closed'
    : extension.status === 'agreed'
      ? `Extension agreed · ${dateLabel(extension.agreed_slot_utc)}`
      : extension.status === 'renegotiating'
        ? `New latest time · ${dateLabel(extension.latest_allowed_utc)}`
        : extension.status === 'negotiating'
          ? `Extension requested · latest ${dateLabel(extension.latest_allowed_utc)}`
          : extension.status === 'rejected'
            ? 'Extension rejected'
            : web.status === 'confirmed'
              ? `Confirmed · ${dateLabel(web.confirmed_slot_utc)}`
              : web.slots_utc.length
                 ? `Start time suggested · ${dateLabel(web.slots_utc[0])}`
                 : Object.keys(web.availability_by_user ?? {}).length
                   ? 'Availability shared · pick a start time'
                   : 'Waiting for availability';
  return (
    <article className="scheduler-match">
      <div className="scheduler-match-main">
        <div className="scheduler-match-meta"><span>{schedule.tournament}</span><span aria-hidden="true">·</span><span className="scheduler-round">{schedule.round}</span></div>
        <h3>{schedule.players.join('  vs  ')}</h3>
        <div className="scheduler-match-sub">
          {summary}
        </div>
      </div>
      <div className="scheduler-match-actions">
        <span className={`scheduler-pill ${closed ? '' : web.status === 'confirmed' ? 'scheduler-pill--confirmed' : 'scheduler-pill--pending'}`}>
          {closed ? 'Closed' : web.status === 'confirmed' ? 'Confirmed' : 'Pending'}
        </span>
        <Link className="btn btn-sm" href={`/match-scheduler/${encodeURIComponent(schedule.schedule_id)}`}>View details</Link>
      </div>
    </article>
  );
}

export default function MatchSchedulerBoard({ state, highlightedTournament, highlightedMatch }: Props) {
  const [filter, setFilter] = useState('');
  const activeSchedules = state.schedules.filter((schedule) =>
    !['closed', 'complete', 'completed', 'settled', 'cancelled', 'canceled', 'forfeit'].includes(schedule.status.toLowerCase()),
  );
  const matches = state.matches.filter((match) =>
    !filter || `${match.tournament} ${match.round} ${match.players.join(' ')}`.toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <main className="scheduler-page">
      <div className="scheduler-intro">
        <span className="scheduler-pill scheduler-pill--verified">Official draw</span>
        <div><strong>Share when you can play, in your own time.</strong> Your opponent sees each window in their time, picks a start, and you confirm with one tap — here or in Discord.</div>
      </div>

      {state.verified ? (
        <>
          <section className="scheduler-section" aria-labelledby="open-matches-heading">
            <div className="scheduler-heading">
              <div><h2 id="open-matches-heading">Your draw matches</h2><p>Official WTSL matches available to schedule.</p></div>
              <span className="scheduler-count">{matches.length} available</span>
            </div>
            {state.matches.length > 4 && (
              <label className="scheduler-form" style={{ marginBottom: 12 }}>
                <span>Find a match</span>
                <input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Tournament, round or player" />
              </label>
            )}
            {state.matches.length === 0 ? (
              <div className="scheduler-empty"><strong>No open draw matches right now</strong>When a new official WTSL draw match is ready, it will appear here.</div>
            ) : matches.length === 0 ? (
              <div className="scheduler-empty"><strong>No matches found</strong>Try another tournament, round or player name.</div>
            ) : (
              <div className="scheduler-match-list">
                {matches.map((match) => (
                  <MatchCard
                    key={`${match.tournament_id}-${match.match_id}`}
                    match={match}
                    highlighted={Boolean(highlightedTournament && highlightedMatch && match.tournament_id === highlightedTournament && match.match_id === highlightedMatch)}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="scheduler-section" aria-labelledby="active-schedules-heading">
            <div className="scheduler-heading">
              <div><h2 id="active-schedules-heading">Active schedules</h2><p>Proposals and confirmed times for your matches.</p></div>
              <span className="scheduler-count">{activeSchedules.length} active</span>
            </div>
            {activeSchedules.length === 0 ? (
              <div className="scheduler-empty"><strong>No schedules started</strong>Choose an open draw match above to begin coordinating a time.</div>
            ) : (
              <div className="scheduler-match-list">{activeSchedules.map((schedule) => <ScheduleCard key={schedule.schedule_id} schedule={schedule} />)}</div>
            )}
          </section>
        </>
      ) : (
        <section className="scheduler-section scheduler-empty" aria-live="polite">
          <strong>Your Forum account is not linked to a verified WTSL player</strong>
          Match scheduling is available to verified players. Link your player profile from your account settings, then return here.
          <div><Link className="btn btn-primary btn-sm" href="/profile">Open your profile</Link></div>
        </section>
      )}
    </main>
  );
}
