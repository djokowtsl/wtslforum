import type { Metadata } from 'next';
import styles from './tutorial.module.css';

const title = 'Match Scheduler Tutorial';
const description = 'WTSL match scheduler walkthrough.';
const poster = '/tutorials/match-scheduler-poster.jpg';
const preview = '/tutorials/match-scheduler-preview.jpg';

export const metadata: Metadata = {
  metadataBase: new URL('https://www.wtslforum.com'),
  title,
  description,
  alternates: { canonical: '/tutorials/match-scheduler' },
  openGraph: {
    siteName: title,
    url: 'https://www.wtslforum.com/tutorials/match-scheduler',
    title,
    description,
    type: 'website',
    images: [{ url: preview, width: 1200, height: 630, alt: title }],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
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

        <a className={styles.schedulerLink} href="/match-scheduler">
          Open the match scheduler <span aria-hidden="true">↗</span>
        </a>
      </section>
    </main>
  );
}
