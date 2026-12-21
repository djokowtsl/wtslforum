import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dmoCatalogClipAnimationName,
  dmoCatalogClipForAnimation,
  dmoCharacterRosterAnimations,
  dmoReconcileSavedCharacterPicks,
  dmoRosterCharacterClips,
} from '../lib/dmoCharacterAnimations.mjs';
import { dmoCharacterNameKey, getDmoCharacterAppearance } from '../lib/dmoCharacterAppearance.mjs';
import { getDmoCharacterGestures } from '../lib/dmoCharacterGestures.mjs';

function clip(id, animation, overrides = {}) {
  return {
    id,
    file: `${id}.wtm`,
    label: animation,
    sourceBundle: animation.toLowerCase(),
    originalClipName: `${animation}.fbx~${animation}`,
    author: 'test',
    frameCount: 30,
    duration: 1,
    hidden: false,
    acceleration: '',
    accelerationVariant: false,
    sourceHandedness: null,
    events: { kind: 'strike', contactTime: 0.5 },
    ...overrides,
  };
}

const catalog = {
  format: 'WTMC1',
  rig: {},
  clips: [
    clip('old-fh', 'Kyrgios-FH'),
    clip('new-fh', 'Kyrgios-FH_v2'),
    clip('new-fh-acc', 'Kyrgios-FH_v2', { accelerationVariant: true }),
    clip('old-bh', 'kyrgios-bh1'),
    clip('serve', 'Kyrgios-Serve_v2', { events: { kind: 'serve', contactTime: 1 } }),
    clip('adf-fh', 'Davidovich Fokina-FH'),
    clip('adf-bh', 'Davidovich Fokina-BH'),
    clip('adf-serve', 'Davidovich Fokina-Serve', { events: { kind: 'serve', contactTime: 1 } }),
  ],
};

test('the roster map follows each character’s main WTSL 4.5 version', () => {
  const kyrgios = dmoCharacterRosterAnimations('Nick Kyrgios');
  assert.equal(kyrgios.forehand, 'Kyrgios-FH_v2');
  assert.equal(kyrgios.backhand, 'Kyrgios-BH_v3');
  assert.equal(kyrgios['slice-forehand'], null, 'the game’s own numbered animation is not bundled');
  assert.deepEqual(dmoCharacterRosterAnimations('Nick Kyrgios v2 (ATP)'), kyrgios);
  assert.equal(dmoCharacterRosterAnimations('Nobody Atall'), null);
});

test('Davidovich Fokina is known under the name the game stores too', () => {
  for (const name of ['Alejandro Davidovich Fokina', 'Alejandro Davidovic Fokina', 'A. Davidovich Fokina']) {
    assert.equal(dmoCharacterNameKey(name), 'alejandro davidovich fokina', name);
    assert.equal(getDmoCharacterAppearance(name)?.heightCm, 180, name);
    assert.equal(dmoCharacterRosterAnimations(name)?.forehand, 'Davidovich Fokina-FH', name);
    assert.equal(getDmoCharacterGestures(name).RagingFist, 14, name);
  }
});

test('catalog clips are matched by the animation they were converted from', () => {
  assert.equal(dmoCatalogClipAnimationName(catalog.clips[1]), 'Kyrgios-FH_v2');
  assert.equal(dmoCatalogClipForAnimation(catalog, 'kyrgios-fh_v2')?.id, 'new-fh', 'case-insensitive, regular clip first');
  assert.equal(dmoCatalogClipForAnimation(catalog, 'Kyrgios-BH_v3'), null);
});

test('roster clips cover the bundled strokes and leave the rest to the usual choice', () => {
  const clips = dmoRosterCharacterClips(catalog, 'Nick Kyrgios');
  assert.deepEqual(
    Object.fromEntries(Object.entries(clips).map(([stroke, value]) => [stroke, value.id])),
    { forehand: 'new-fh', serve: 'serve' },
  );
  assert.deepEqual(
    Object.keys(dmoRosterCharacterClips(catalog, 'Alejandro Davidovic Fokina')),
    ['forehand', 'backhand', 'serve'],
  );
  assert.deepEqual(dmoRosterCharacterClips(null, 'Nick Kyrgios'), {});
});

test('a profile saved before the update takes the new roster animation', () => {
  const saved = {
    forehand: { clipId: 'old-fh', sourceHandedness: 'right' },
    backhand: { clipId: 'old-bh', sourceHandedness: 'right' },
    serve: { clipId: 'serve', sourceHandedness: 'right' },
  };
  const picks = dmoReconcileSavedCharacterPicks(catalog, 'Nick Kyrgios', saved);
  assert.deepEqual(picks.forehand, { clipId: 'new-fh', sourceHandedness: 'right' }, 'old forehand replaced');
  assert.deepEqual(picks.backhand, saved.backhand, 'new backhand is not bundled yet, so the saved one stays');
  assert.deepEqual(picks.serve, saved.serve, 'already the roster animation');
  assert.deepEqual(saved.forehand.clipId, 'old-fh', 'the saved profile itself is not changed');
});

test('a saved clip that is the same animation, or is missing from the catalog, is handled', () => {
  const sameAnimation = dmoReconcileSavedCharacterPicks(catalog, 'Nick Kyrgios', {
    forehand: { clipId: 'new-fh-acc', sourceHandedness: 'left' },
  });
  assert.equal(sameAnimation.forehand.clipId, 'new-fh-acc');
  const missing = dmoReconcileSavedCharacterPicks(catalog, 'Nick Kyrgios', {
    forehand: { clipId: 'deleted-clip', sourceHandedness: 'left' },
  });
  assert.deepEqual(missing.forehand, { clipId: 'new-fh', sourceHandedness: 'left' });
  assert.deepEqual(
    dmoReconcileSavedCharacterPicks(catalog, 'Unknown Player', { forehand: { clipId: 'old-fh', sourceHandedness: 'right' } }),
    { forehand: { clipId: 'old-fh', sourceHandedness: 'right' } },
  );
});
