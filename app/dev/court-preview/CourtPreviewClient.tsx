'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import DmoLiveCourt3D from '@/components/DmoLiveCourt3D';
import type { Te4LiveSnapshot } from '@/lib/te4DmoLive';

// ?surface=hard|clay|grass  ?wta=1  ?stadium=<venue name>
function previewSnapshot(stadium: string | null): Te4LiveSnapshot {
  // court samples (centimetres): ball along-court x, across-court y, height z, then player one x, y and
  // player two x, y. Negative x is player one's end.
  const court: number[][] = [];
  for (let f = 0; f < 120; f++) court.push([-900 + f * 2, 150, 120, -1230, 180, 1250, -260]);
  return {
    version: 1,
    filename: 'court-preview.dmo',
    stadium,
    players: ['Player One', 'Player Two'],
    handedness: ['right', 'right'],
    frameCount: 240,
    courtFrameCount: court.length,
    courtFrameIndices: court.map((_, i) => i * 2),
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
      <DmoLiveCourt3D snapshot={previewSnapshot(q.get('stadium'))} surface={surface as never}
        playbackSpeed={1 as never} isWta={q.get('wta') === '1'} playerCharacters={[q.get('p1'), q.get('p2')]} />
    </main>
  );
}

export default function CourtPreviewClient() {
  return <Suspense><Preview /></Suspense>;
}
