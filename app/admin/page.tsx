import { redirect } from 'next/navigation';
import { safe } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { getArticles, getTopics } from '@/lib/queries';
import { listClaims } from '@/lib/player-claims';
import { listDmoSubmissions } from '@/lib/dmo-submissions';
import { listIncompleteDmoSubmissions } from '@/lib/dmoReplayMetadataGaps.mjs';
import AdminSyncButton from '@/components/AdminSyncButton';
import PageHero from '@/components/PageHero';

export const dynamic = 'force-dynamic';

export default async function Admin() {
  const u = await getSession();
  if (!u) redirect('/api/auth/discord');
  if (!u.isAdmin) redirect('/');
  const [articles, topics, pendingClaims, dmoSubmissions] = await Promise.all([
    safe(() => getArticles(false), [] as any[]),
    safe(() => getTopics(), [] as any[]),
    safe(() => listClaims('pending'), [] as any[]),
    safe(() => listDmoSubmissions(250), [] as any[]),
  ]);
  const incompleteReplays = listIncompleteDmoSubmissions(dmoSubmissions);
  return (
    <>
      <PageHero eyebrow="Staff" title="Admin">Moderation and community publishing.</PageHero>
      <main className="container">
        <div className="admin-grid">
            <div className="admin-card"><h3>Replay &amp; live-stream animations</h3><p className="notice">Choose one animation version per player and stroke for a specific replay or active manual stream. Character defaults are optional.</p><a className="btn btn-sm btn-primary" href="/admin/dmo-animations" style={{ marginTop: 12, display: 'inline-block' }}>Configure animations</a></div>
          <div className="admin-card"><h3>Article desk</h3><p className="notice">Write, preview, save drafts, and update published WTSL stories from one workspace.</p><a className="btn btn-sm btn-primary" href="/admin/articles" style={{ marginTop: 12, display: 'inline-block' }}>Open article desk</a></div>
          <div className="admin-card"><h3>Newsletters</h3><p className="notice">Generate a draft from the latest results, edit and approve it, then publish or copy it for email and Discord.</p><a className="btn btn-sm btn-primary" href="/admin/newsletters" style={{ marginTop: 12, display: 'inline-block' }}>Open newsletters</a></div>
          <div className="admin-card"><h3>Forum overview</h3><div className="stat"><span>Discussions</span><b>{topics.length}</b></div><div className="stat"><span>Articles</span><b>{articles.length}</b></div><p className="notice" style={{ marginTop: 14 }}>Manage community content and staff access.</p><a className="btn btn-sm" href="/admin/moderation" style={{ marginTop: 12, display: 'inline-block' }}>Moderation queue</a><a className="btn btn-sm btn-ghost" href="/admin/roles" style={{ marginTop: 12, marginLeft: 8, display: 'inline-block' }}>Account roles</a></div>
          <div className="admin-card"><h3>Awards</h3><p className="notice">Manage this season&apos;s award nominees, open or close voting, and import Google Form responses.</p><a className="btn btn-sm" href="/admin/awards" style={{ marginTop: 12, display: 'inline-block' }}>Manage awards</a></div>
          <div className="admin-card"><h3>WTSL sync</h3><p className="notice">Players, tournaments and stats sync automatically every hour/day. Use this to force a sync right now.</p><AdminSyncButton /></div>
          <div className="admin-card"><h3>Player verification</h3><p className="notice">{pendingClaims.length} pending request{pendingClaims.length === 1 ? '' : 's'} linking a Discord account to a WTSL player.</p><a className="btn btn-sm" href="/admin/claims" style={{ marginTop: 12, display: 'inline-block' }}>Review requests</a></div>
          <div className="admin-card"><h3>Match schedules</h3><p className="notice">Review real player availability, proposed times, confirmations, and extension status without changing schedules.</p><a className="btn btn-sm" href="/admin/match-scheduler" style={{ marginTop: 12, display: 'inline-block' }}>View schedules</a></div>
          <div className="admin-card"><h3>Match integrity</h3><p className="notice">Submitted DMOs screened with the Online Circuit input analyzer, grouped by its own grades. A lead to review in the replay, not proof.</p><a className="btn btn-sm" href="/admin/dmo-integrity" style={{ marginTop: 12, display: 'inline-block' }}>Review matches</a></div>
          <div className="admin-card"><h3>DMO submissions</h3><p className="notice">Review private match recordings submitted through Discord or the Forum.</p><a className="btn btn-sm" href="/admin/dmo-submissions" style={{ marginTop: 12, display: 'inline-block' }}>Open DMO store</a></div>
          <div className="admin-card"><h3>Replays missing info</h3><p className="notice">{incompleteReplays.length} active replay{incompleteReplays.length === 1 ? '' : 's'} missing character, round, or tournament details.</p><a className="btn btn-sm" href="/admin/dmo-submissions/missing-info" style={{ marginTop: 12, display: 'inline-block' }}>Open missing-info log</a></div>
           <div className="admin-card"><h3>DMO analysis</h3><p className="notice">Upload a private TE4 recording, check the reconstructed score, and inspect ranked highlights in the interactive replay.</p><a className="btn btn-sm" href="/admin/dmo-analysis" style={{ marginTop: 12, display: 'inline-block' }}>Analyze a match</a></div>
           <div className="admin-card"><h3>Coaching reports</h3><p className="notice">Review published match breakdowns and remove reports from public view if consent is withdrawn.</p><a className="btn btn-sm" href="/admin/coaching-reports" style={{ marginTop: 12, display: 'inline-block' }}>Manage reports</a></div>
            <div className="admin-card"><h3>Live Streams</h3><p className="notice">Share a TE4 court reconstruction, a stream from your Discord post, or both.</p><a className="btn btn-sm" href="/livestreams" style={{ marginTop: 12, display: 'inline-block' }}>Open Live Streams</a></div>
        </div>
      </main>
    </>
  );
}
