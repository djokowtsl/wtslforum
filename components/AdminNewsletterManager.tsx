'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Check, Copy, Pencil, Save, Send, Sparkles, Trash2 } from 'lucide-react';
import ArticleRichEditor from '@/components/ArticleRichEditor';
import { articlePlainText, emptyArticleDoc, readArticleContent, type ArticleDoc } from '@/lib/articleContent';
import { docToDiscord, docToEmailHtml, markdownToDoc, splitForDiscord } from '@/lib/newsletterContent';
import { NEWSLETTER_CONTACT } from '@/lib/newsletterVoice';
import styles from './AdminNewsletterManager.module.css';

type Status = 'draft' | 'approved' | 'published';
type Row = { id: number; number: number; subject: string; status: Status; origin: string; publish_on: string | null; created_at: string };
type Issue = Row & { excerpt: string; body: string; cover_url: string | null; notes: string; facts: string; article_slug: string | null };
const PILL: Record<Status, string> = { draft: 'pin', approved: 'cyan', published: 'green' };

async function api(path: string, method = 'GET', body?: unknown) {
  const response = await fetch(`/api/admin/newsletters${path}`, {
    method, credentials: 'include', cache: 'no-store',
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

export default function AdminNewsletterManager() {
  const [rows, setRows] = useState<Row[]>([]);
  const [autoDay, setAutoDay] = useState<number | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [notes, setNotes] = useState('');
  const [yearReview, setYearReview] = useState(false);
  const [pasted, setPasted] = useState('');
  const [issue, setIssue] = useState<Issue | null>(null);
  const [subject, setSubject] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [bodyDoc, setBodyDoc] = useState<ArticleDoc>(emptyArticleDoc);
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [publishOn, setPublishOn] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{ text: string; error?: boolean }>({ text: '' });

  const load = useCallback(async () => {
    const data = await api('');
    setRows(data.newsletters);
    setAutoDay(data.autoDay);
    setFrom(data.next.from);
    setTo(data.next.to);
    setYearReview(data.next.to.slice(5, 7) === '12');
  }, []);
  useEffect(() => { load().catch((error: Error) => setMessage({ text: error.message, error: true })); }, [load]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function run(label: string, task: () => Promise<string>) {
    if (busy) return;
    setBusy(label);
    setMessage({ text: label });
    try { setMessage({ text: await task() }); }
    catch (error) { setMessage({ text: error instanceof Error ? error.message : 'Something went wrong.', error: true }); }
    finally { setBusy(''); }
  }

  async function open(id: number) {
    const { newsletter } = await api(`/${id}`) as { newsletter: Issue };
    setIssue(newsletter);
    setSubject(newsletter.subject);
    setExcerpt(newsletter.excerpt);
    setBodyDoc(readArticleContent(newsletter.body)?.bodyDoc ?? emptyArticleDoc());
    setPublishOn(newsletter.publish_on ?? '');
    setDirty(false);
  }
  const leave = () => !dirty || window.confirm('This newsletter has unsaved edits. Leave without saving them?');

  const create = (mode: 'ai' | 'text') => {
    if (!leave()) return;
    void run(mode === 'ai' ? 'Reading the latest results and writing a draft. This can take a few minutes…' : 'Creating draft…', async () => {
      const { id } = await api('', 'POST', { mode, from, to, notes, yearReview, markdown: pasted });
      await load();
      await open(id);
      if (mode === 'ai') setNotes(''); else setPasted('');
      return 'Draft ready. Only admins can see it.';
    });
  };

  const save = () => run('Saving…', async () => {
    await api(`/${issue!.id}`, 'PUT', { subject, excerpt, coverUrl: issue!.cover_url, bodyDoc });
    await Promise.all([load(), open(issue!.id)]);
    return 'Draft saved.';
  });
  const act = (action: string, done: string) => run('Updating…', async () => {
    await api(`/${issue!.id}`, 'POST', { action, publishOn: publishOn || null });
    await Promise.all([load(), open(issue!.id)]);
    return done;
  });

  const copy = (label: string, write: () => Promise<void>) => run('Copying…', async () => {
    try { await write(); } catch { throw new Error('Your browser blocked copying. Click inside the page and try again.'); }
    return `${label} copied.`;
  });
  const emailHtml = () => docToEmailHtml(bodyDoc);
  const discordParts = splitForDiscord(docToDiscord({ type: 'doc', content: [
    { type: 'paragraph', content: [{ type: 'text', text: subject, marks: [{ type: 'bold' }] }] },
    ...bodyDoc.content, ...markdownToDoc(NEWSLETTER_CONTACT).content,
  ] }));
  const locked = issue?.status === 'published' || Boolean(busy);

  return (
    <div className={`article-studio ${styles.stack}`}>
      <header className="article-studio-head"><div><span className="eyebrow">WTSL · Staff publishing</span><h1>Newsletters</h1>
        <p className="muted">Drafts stay private to admins until you approve and publish them.</p></div></header>
      <p className="article-save-state" data-kind={message.error ? 'error' : 'info'} role="status" aria-live="polite">{message.text}</p>

      <section className="article-studio-panel">
        <div className="article-studio-panel-head"><h2>New newsletter</h2></div>
        <div className={`article-studio-panel-body ${styles.stack}`}>
          <div className={styles.row}>
            <label>Results from<input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} /></label>
            <label>To<input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} /></label>
            <label className={styles.check}><input type="checkbox" checked={yearReview} onChange={(event) => setYearReview(event.target.checked)} />Year in review, with season stats</label>
          </div>
          <label className="article-field"><span>News to work in</span><small>Paste Discord posts, mod stats, thank-yous or announcements. Say who each one is from, so other communities&apos; numbers are not used as ours.</small>
            <textarea value={notes} maxLength={30000} onChange={(event) => setNotes(event.target.value)} placeholder={'From the XKT Discord: …\nForum news: …\nMod update: …'} /></label>
          <div className="article-form-actions"><button type="button" className="btn btn-primary" disabled={Boolean(busy) || !from || !to} onClick={() => create('ai')}><Sparkles size={15} /> Generate draft</button></div>
          <details><summary>Or paste a finished newsletter</summary>
            <div className={styles.stack}>
              <textarea aria-label="Finished newsletter text" value={pasted} maxLength={60000} onChange={(event) => setPasted(event.target.value)} />
              <div className="article-form-actions"><button type="button" className="btn" disabled={Boolean(busy) || !pasted.trim()} onClick={() => create('text')}>Create draft from text</button></div>
            </div>
          </details>
          <div className={styles.row}><label>Automatic drafts
            <select value={autoDay ?? ''} disabled={Boolean(busy)} onChange={(event) => {
              const value = event.target.value ? Number(event.target.value) : null;
              void run('Saving schedule…', async () => { await api('', 'PATCH', { autoDay: value }); setAutoDay(value); return value ? `A draft will be written each month from day ${value}. You still approve it.` : 'Automatic drafts are off.'; });
            }}><option value="">Off</option>{Array.from({ length: 28 }, (_, index) => <option key={index} value={index + 1}>Monthly, day {index + 1}</option>)}</select></label></div>
        </div>
      </section>

      <section className="article-studio-panel">
        <div className="article-studio-panel-head"><h2>All issues</h2></div>
        {rows.length ? rows.map((row) => <div className="article-manager-row" key={row.id}>
          <div><span className="article-manager-title">{row.subject}</span><div className="article-manager-meta"><span className={`pill ${PILL[row.status]}`}>{row.status}</span>
            {row.origin !== 'manual' && <span>{row.origin === 'scheduled' ? 'Automatic draft' : 'AI draft'}</span>}{row.status === 'approved' && row.publish_on && <span>Publishes {row.publish_on}</span>}</div></div>
          <div className="article-manager-actions"><button type="button" className="btn btn-sm" disabled={Boolean(busy)} onClick={() => { if (leave()) void run('Opening…', async () => { await open(row.id); return ''; }); }}><Pencil size={14} /> Open</button></div>
        </div>) : <div className="article-manager-empty"><strong>No newsletters yet.</strong>Generate a draft or paste one above.</div>}
      </section>

      {issue && <section className="article-studio-panel" aria-label="Newsletter editor">
        <div className="article-studio-panel-head"><h2>Issue {issue.number}</h2><span className={`pill ${PILL[issue.status]}`}>{issue.status}</span></div>
        <div className={`article-studio-panel-body ${styles.stack}`}>
          <label className="article-field"><span>Subject</span><input type="text" value={subject} maxLength={200} disabled={locked} onChange={(event) => { setSubject(event.target.value); setDirty(true); }} /></label>
          <label className="article-field"><span>Forum introduction</span><small>Shown on the Articles page, not in the email.</small><input type="text" value={excerpt} maxLength={1000} disabled={locked} onChange={(event) => { setExcerpt(event.target.value); setDirty(true); }} /></label>
          <div className="article-field"><span>Newsletter</span><ArticleRichEditor key={issue.id} mode="body" label="Newsletter body" value={bodyDoc} disabled={locked} onUploadingChange={setUploading} onChange={(value) => { setBodyDoc(value); setDirty(true); }} /></div>

          {issue.status !== 'published' ? <>
            <div className="article-form-actions"><button type="button" className="btn btn-primary" disabled={locked || uploading || !dirty} onClick={() => void save()}><Save size={15} /> Save draft</button></div>
            <div className={styles.row}>
              <label>Publish on (optional)<input type="date" value={publishOn} disabled={locked} onChange={(event) => setPublishOn(event.target.value)} /></label>
              <button type="button" className="btn" disabled={locked || dirty} onClick={() => void act('approve', publishOn ? `Approved. It will publish on ${publishOn}.` : 'Approved. Publish it when you are ready.')}><Check size={15} /> {issue.status === 'approved' ? 'Update approval' : 'Approve'}</button>
              {issue.status === 'approved' && <><button type="button" className="btn btn-primary" disabled={locked || dirty} onClick={() => { if (window.confirm('Publish this on the Forum and announce it in Discord now? This does not send any email.')) void act('publish', 'Published on the Forum and announced in Discord.'); }}><Send size={15} /> Publish now</button>
                <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => void act('unapprove', 'Moved back to draft.')}>Back to draft</button></>}
            </div>
            {dirty && <p className="notice">Save your edits before approving or publishing. Saving an approved issue moves it back to draft.</p>}
          </> : <p className="notice">Published. {issue.article_slug && <a href={`/articles/${encodeURIComponent(issue.article_slug)}`} target="_blank" rel="noreferrer">View on the Forum <ArrowUpRight size={14} /></a>} To change it there, use the Article desk.</p>}

          <div><h3>Copy for elsewhere</h3><div className="article-form-actions">
            <button type="button" className="btn btn-sm" onClick={() => void copy('Subject', () => navigator.clipboard.writeText(subject))}><Copy size={14} /> Subject</button>
            <button type="button" className="btn btn-sm" onClick={() => void copy('Email', () => navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([emailHtml()], { type: 'text/html' }), 'text/plain': new Blob([articlePlainText(bodyDoc)], { type: 'text/plain' }) })]))}><Copy size={14} /> Email, formatted</button>
            <button type="button" className="btn btn-sm" onClick={() => void copy('Email HTML', () => navigator.clipboard.writeText(emailHtml()))}><Copy size={14} /> Email, HTML code</button>
            {discordParts.map((part, index) => <button type="button" className="btn btn-sm" key={index} onClick={() => void copy(`Discord message ${index + 1}`, () => navigator.clipboard.writeText(part))}><Copy size={14} /> Discord {index + 1}/{discordParts.length}</button>)}
          </div></div>

          {(issue.facts || issue.notes) && <details open={issue.facts.startsWith('CHECK')}><summary>Sources and checks</summary><pre className={styles.sources}>{issue.facts}{issue.notes && `\n\nSTAFF NOTES\n${issue.notes}`}</pre></details>}
          <div className="article-form-actions"><button type="button" className="btn btn-sm btn-ghost" disabled={Boolean(busy)} onClick={() => { if (window.confirm(`Delete ${issue.subject}? This cannot be undone.${issue.status === 'published' ? ' The Forum article stays up.' : ''}`)) void run('Deleting…', async () => { await api(`/${issue.id}`, 'DELETE'); setIssue(null); setDirty(false); await load(); return 'Newsletter deleted.'; }); }}><Trash2 size={14} /> Delete</button></div>
        </div>
      </section>}
    </div>
  );
}
