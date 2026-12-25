import type { Metadata } from 'next';
import styles from './tutorial.module.css';

const title = 'Match Scheduler Tutorial';
const poster = '/tutorials/match-scheduler-poster.jpg';
const preview = '/tutorials/match-scheduler-card-v2.jpg';
const verificationUrl =
  'https://discord.com/channels/786583939028090881/1246542846585212960/1552037696392929421';

export const metadata: Metadata = {
  metadataBase: new URL('https://www.wtslforum.com'),
  title: { absolute: title },
  description: '',
  alternates: { canonical: '/tutorials/match-scheduler' },
  openGraph: {
    url: 'https://www.wtslforum.com/tutorials/match-scheduler',
    title,
    type: 'website',
    images: [{ url: preview, width: 1200, height: 630, alt: 'Match scheduling in Discord' }],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    images: [preview],
  },
};

export default function MatchSchedulerTutorialPage() {
  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="tutorial-title">
        <div className={styles.heading}>
          <span className={styles.eyebrow}>WTSL Forum</span>
          <h1 id="tutorial-title">{title}</h1>
        </div>

        <video
          className={styles.video}
          controls
          playsInline
          preload="metadata"
          poster={poster}
          aria-label={title}
        >
          <source src="/tutorials/match-scheduler.mp4" type="video/mp4" />
          Your browser does not support HTML video.
        </video>

        <aside className={styles.guide} aria-label="Match scheduler help">
          <section>
            <h2>Before you schedule</h2>
            <p>
              Your Discord account must be linked to your WTSL player identity.
              {' '}
              <a href={verificationUrl} target="_blank" rel="noreferrer">
                Request player verification
              </a>
              .
            </p>
          </section>
          <section>
            <h2>Need a fallback?</h2>
            <p>
              Use <code>/pm</code> to message your opponent if you can&apos;t use
              the scheduler.
            </p>
          </section>
        </aside>

        <a className={styles.schedulerLink} href="/match-scheduler">
          Open the match scheduler <span aria-hidden="true">↗</span>
        </a>
      </section>
    </main>
  );
}
