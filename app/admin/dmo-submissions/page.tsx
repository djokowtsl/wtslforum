import { redirect } from 'next/navigation';
import PageHero from '@/components/PageHero';
import DmoDeliveryRetryButton from '@/components/DmoDeliveryRetryButton';
import DmoReplayPublicationControl from '@/components/DmoReplayPublicationControl';
import DmoSubmissionVisibilityControl from '@/components/DmoSubmissionVisibilityControl';
import DmoSubmissionTagEditor from '@/components/DmoSubmissionTagEditor';
import { getSession } from '@/lib/auth';
import { listDmoSubmissions } from '@/lib/dmo-submissions';
import { listIncompleteDmoSubmissions } from '@/lib/dmoReplayMetadataGaps.mjs';
import { safe } from '@/lib/db';
import { getDmoIntegrityLevels } from '@/lib/dmoIntegrity';
import { DMO_INTEGRITY_LEVELS, type DmoIntegrityLevel } from '@/lib/dmoIntegrityScore.mjs';
import integrityStyles from '@/components/DmoIntegrity.module.css';

export const dynamic = 'force-dynamic';

function playerReplayStyle(hand: string | null, backhand: string | null) {
  const playingHand = hand === 'left' ? 'Left-handed' : hand === 'right' ? 'Right-handed' : null;
  const backhandGrip = backhand === 'one-handed'
    ? 'One-handed backhand'
    : backhand === 'two-handed'
      ? 'Two-handed backhand'
      : null;
  return [playingHand, backhandGrip].filter(Boolean).join(' · ') || 'Not recorded';
}

export default async function AdminDmoSubmissions() {
  const user = await getSession();
  if (!user) redirect('/api/auth/discord');
  if (!user.isAdmin) redirect('/');
  const submissions = await listDmoSubmissions(250);
  const incompleteReplays = listIncompleteDmoSubmissions(submissions);
  const integrity = await safe(
    () => getDmoIntegrityLevels(submissions.map((submission) => Number(submission.id))),
    new Map(),
  );

  return (
    <>
      <PageHero eyebrow="Staff" title="DMO submissions">
        Private match recordings submitted through Discord and the Forum.
      </PageHero>
      <main className="container">
        {incompleteReplays.length > 0 && (
          <div className="admin-card" style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <p className="notice" style={{ margin: 0 }}>{incompleteReplays.length} active replay{incompleteReplays.length === 1 ? '' : 's'} still missing character, round, or tournament information.</p>
            <a className="btn btn-sm" href="/admin/dmo-submissions/missing-info">Open missing-info log</a>
          </div>
        )}
        <div style={{ display: 'grid', gap: 14 }}>
          {submissions.length === 0 ? (
            <div className="notice">No DMO submissions have been received yet.</div>
          ) : submissions.map((submission) => {
            const id = Number(submission.id);
            const submissionId = String(submission.id);
            const submissionDate = submission.submission_date instanceof Date
              ? submission.submission_date.toISOString().slice(0, 10)
              : String(submission.submission_date).slice(0, 10);
            const displayDate = new Date(`${submissionDate}T00:00:00Z`).toLocaleDateString('en-GB', {
              timeZone: 'UTC',
              dateStyle: 'medium',
            });
            return (
              <article className="admin-card" key={submissionId}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <h3 style={{ margin: 0 }}>{submission.tournament} — {submission.round_name}</h3>
                  <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    {(() => {
                      const scan = integrity.get(id);
                      if (!scan || scan.status === 'no_file') return null;
                      const label = scan.status === 'done'
                        ? `Analyzer: ${DMO_INTEGRITY_LEVELS[(scan.level ?? 'none') as DmoIntegrityLevel].label}`
                        : "Analyzer: couldn't analyse";
                      return (
                        <a
                          className={integrityStyles.level}
                          data-level={scan.status === 'done' ? scan.level ?? 'none' : 'unsupported'}
                          href={`/admin/dmo-integrity#match-${id}`}
                          title="Match integrity screening (admins only)"
                        >
                          {label}
                        </a>
                      );
                    })()}
                    <span className="notice">Submission date: {displayDate}</span>
                  </span>
                </div>
                <p style={{ margin: '10px 0 6px' }}>
                  <strong>{submission.player1}</strong> vs <strong>{submission.player2}</strong>
                </p>
                {(submission.player1_character || submission.player2_character
                  || submission.player1_handedness || submission.player2_handedness
                  || submission.player1_backhand_type || submission.player2_backhand_type) && (
                  <p className="notice" style={{ margin: '0 0 8px' }}>
                    Replay setup: {submission.player1} — {submission.player1_character || 'No selected character'}
                    {' · '}{playerReplayStyle(submission.player1_handedness, submission.player1_backhand_type)};{' '}
                    {submission.player2} — {submission.player2_character || 'No selected character'}
                    {' · '}{playerReplayStyle(submission.player2_handedness, submission.player2_backhand_type)}
                  </p>
                )}
                <p className="notice" style={{ marginBottom: 12 }}>
                  Submitted by {submission.account_name || submission.submitter_name}
                  {submission.submitter_discord_id ? ` · Discord ${submission.submitter_discord_id}` : ''}
                  {' · '}Source: {submission.source === 'discord' ? 'Discord' : 'Forum'}
                </p>
                <DmoReplayPublicationControl
                  id={submissionId}
                  hasDmoFile={Boolean(
                    submission.private_blob_pathname
                    && /\.dmo$/i.test(String(submission.file_name || submission.private_blob_pathname)),
                  )}
                  publicShareConsent={submission.public_share_consent === true}
                  overrideActive={submission.public_replay_override_active === true}
                />
                <DmoSubmissionVisibilityControl
                  id={submissionId}
                  hidden={Boolean(submission.hidden_at)}
                  hiddenBy={submission.hidden_by || ''}
                />
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <DmoSubmissionTagEditor
                    id={id}
                    tournament={submission.tournament}
                    roundName={submission.round_name}
                    player1={submission.player1}
                    player2={submission.player2}
                    player1Character={submission.player1_character ?? ''}
                    player2Character={submission.player2_character ?? ''}
                    player1Handedness={submission.player1_handedness ?? ''}
                    player2Handedness={submission.player2_handedness ?? ''}
                    player1BackhandType={submission.player1_backhand_type ?? ''}
                    player2BackhandType={submission.player2_backhand_type ?? ''}
                    externalUrl={submission.external_url}
                    submissionDate={submissionDate}
                    coachShareUrl={submission.coach_share_url}
                    coachGroupShareConsent={submission.coach_group_share_consent === true}
                  />
                  {submission.private_blob_pathname && (
                    <a className="btn btn-sm" href={`/api/admin/dmo-submissions/${id}/file`}>
                      Download {submission.file_name || '.dmo file'}
                    </a>
                  )}
                  {submission.external_url && (
                    <a className="btn btn-sm btn-ghost" href={submission.external_url} target="_blank" rel="noreferrer">
                      Open recording link
                    </a>
                  )}
                  <span className="notice">
                    Discord delivery: {submission.discord_delivery_status}
                    {submission.discord_message_id ? ` · message ${submission.discord_message_id}` : ''}
                  </span>
                  {submission.source === 'forum' && submission.discord_delivery_status !== 'sent' && (
                    <DmoDeliveryRetryButton id={id} />
                  )}
                </div>
                {submission.discord_delivery_error && submission.discord_delivery_status !== 'sent' && (
                  <p className="notice" style={{ marginTop: 12 }}>{submission.discord_delivery_error}</p>
                )}
              </article>
            );
          })}
        </div>
      </main>
    </>
  );
}
