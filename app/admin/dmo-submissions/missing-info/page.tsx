import { redirect } from 'next/navigation';
import PageHero from '@/components/PageHero';
import DmoSubmissionTagEditor from '@/components/DmoSubmissionTagEditor';
import { getSession } from '@/lib/auth';
import { listDmoSubmissions } from '@/lib/dmo-submissions';
import { listIncompleteDmoSubmissions } from '@/lib/dmoReplayMetadataGaps.mjs';

export const dynamic = 'force-dynamic';

export default async function AdminMissingReplayInfoPage() {
  const user = await getSession();
  if (!user) redirect('/api/auth/discord');
  if (!user.isAdmin) redirect('/');

  const submissions = await listDmoSubmissions(250);
  const incomplete = listIncompleteDmoSubmissions(submissions);

  return (
    <>
      <PageHero eyebrow="Staff" title="Match replays missing information">
        Submitted recordings that still need character, round, or tournament details so broadcasts render with accurate character animations.
      </PageHero>
      <main className="container">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
          <a className="btn btn-sm btn-ghost" href="/admin">Back to Admin</a>
          <a className="btn btn-sm" href="/admin/dmo-submissions">All DMO submissions</a>
          <span className="notice">
            {incomplete.length} active replay{incomplete.length === 1 ? '' : 's'} missing information
          </span>
        </div>

        <div style={{ display: 'grid', gap: 14 }}>
          {incomplete.length === 0 ? (
            <div className="notice">All active match replays have complete tournament, round, and character information.</div>
          ) : incomplete.map(({ submission, missingFields }) => {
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
                  <h3 style={{ margin: 0 }}>
                    #{id} · {submission.tournament || 'Missing tournament'} — {submission.round_name || 'Missing round'}
                  </h3>
                  <span className="notice">Submission date: {displayDate}</span>
                </div>
                <p style={{ margin: '10px 0 6px' }}>
                  <strong>{submission.player1 || 'Unknown player 1'}</strong> vs <strong>{submission.player2 || 'Unknown player 2'}</strong>
                </p>
                <p className="notice" style={{ margin: '0 0 8px' }}>
                  <strong>Missing:</strong> {missingFields.join(' · ')}
                </p>
                <p className="notice" style={{ marginBottom: 12 }}>
                  Submitted by {submission.account_name || submission.submitter_name}
                  {' · '}Source: {submission.source === 'discord' ? 'Discord' : 'Forum'}
                  {submission.file_name ? ` · File: ${submission.file_name}` : ''}
                </p>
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
              </article>
            );
          })}
        </div>
      </main>
    </>
  );
}
