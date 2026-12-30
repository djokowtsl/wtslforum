'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import DmoLiveCourt3D from '@/components/DmoLiveCourt3D';
import type { Te4LiveSnapshot } from '@/lib/te4DmoLive';

// ?surface=hard|clay|grass  ?wta=1  ?stadium=<venue name>
function previewSnapshot(stadium: string | null, rally = false): Te4LiveSnapshot {
  // court samples (centimetres): ball along-court x, across-court y, height z, then player one x, y and
  // player two x, y. Negative x is player one's end.
  const court: number[][] = [];
  const events: { frame: number; kind: string; player?: number; shotType?: string; speedKmh?: number }[] = [];
  if (rally) {
    // ?rally=1: a baseline rally where both players sprint wide and stop at the ball (slides on clay).
    const side = (n: number) => (n % 2 ? 1 : -1) * 380;
    for (let f = 0; f < 900; f++) {
      const shot = Math.floor(f / 60), t = (f % 60) / 60;
      const run = (n: number) => Math.min(1, (f - n * 120) / 36);
      const p1 = side(Math.floor(f / 120)) * Math.max(0, run(Math.floor(f / 120)));
      const p2 = -side(Math.floor((f + 60) / 120)) * Math.max(0, Math.min(1, (f + 60 - Math.floor((f + 60) / 120) * 120) / 36));
      const dir = shot % 2 ? -1 : 1;
      court.push([dir * (-1150 + t * 2300), (dir > 0 ? p1 : p2) * (1 - t) + (dir > 0 ? p2 : p1) * t, 100 + Math.sin(t * Math.PI) * 180,
        -1180, p1, 1180, p2]);
      if (f % 60 === 59) events.push({ frame: f, kind: 'shot', player: shot % 2 ? 1 : 2, shotType: 'rally', speedKmh: 120 });
    }
  } else {
    for (let f = 0; f < 120; f++) court.push([-900 + f * 2, 150, 120, -1230, 180, 1250, -260]);
  }
  return {
    version: 1,
    filename: 'court-preview.dmo',
    stadium,
    players: ['Player One', 'Player Two'],
    handedness: ['right', 'right'],
    frameCount: rally ? court.length : 240,
    courtFrameCount: court.length,
    courtFrameIndices: court.map((_, i) => (rally ? i : i * 2)),
    frameRate: 60,
    trajectoryEvents: events,
    pointCount: 0,
    bestOf: 3,
    score: { sets: [], games: [0, 0], points: [0, 0], pointText: ['0', '0'], tiebreak: false, server: 1 },
    currentPoint: { number: 1, server: 1, rallyHits: 0, serveSpeedKmh: null, inProgress: true },
    winChance: [50, 50],
    winHistory: [],
    stats: [0, 1].map(() => ({ servicePoints: 0, servicePointsWon: 0, serviceWinRate: null, pointsWon: 0,
      firstServeFaults: 0, acesOrUnreturned: 0 })),
    recentPoints: [],
    court,
  } as unknown as Te4LiveSnapshot;
}

function Preview() {
  const q = useSearchParams();
  const surface = (q.get('surface') ?? 'hard') as 'hard' | 'clay' | 'grass';
  return (
    <main style={{ padding: 0 }}>
      <DmoLiveCourt3D snapshot={previewSnapshot(q.get('stadium'), q.get('rally') === '1')} surface={surface as never}
        playbackSpeed={1 as never} fullReplay={q.get('rally') === '1'} initialReplayFrame={q.get('frame') ? Number(q.get('frame')) : null} isWta={q.get('wta') === '1'} playerCharacters={[q.get('p1'), q.get('p2')]} />
    </main>
  );
}

export default function CourtPreviewClient() {
  return <Suspense><Preview /></Suspense>;
}
