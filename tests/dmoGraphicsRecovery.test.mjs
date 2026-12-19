import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  DMO_GRAPHICS_FAILURE_WINDOW_MS,
  DMO_GRAPHICS_MAX_REBUILDS,
  createDmoGraphicsRecovery,
  dmoGraphicsExtraSpectators,
  dmoGraphicsPixelScale,
  dmoGraphicsShadowsAllowed,
  planDmoGraphicsRecovery,
} from '../lib/dmoGraphicsRecovery.mjs';

const source = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('a failure mid-match rebuilds the 3D court, and only a run of them gives up', () => {
  let state = createDmoGraphicsRecovery();
  let lastDelay = 0;
  for (let i = 0; i < DMO_GRAPHICS_MAX_REBUILDS; i += 1) {
    const plan = planDmoGraphicsRecovery(state, 1_000 + i * 5_000);
    assert.equal(plan.action, 'rebuild');
    assert.ok(plan.delayMs > lastDelay);
    lastDelay = plan.delayMs;
    state = plan.state;
  }
  assert.equal(planDmoGraphicsRecovery(state, 20_000).action, 'fallback');
  // After a good spell the count starts again.
  assert.equal(planDmoGraphicsRecovery(state, 20_000 + DMO_GRAPHICS_FAILURE_WINDOW_MS).action, 'rebuild');
});

test('a device that never drew a frame goes straight to the simplified court', () => {
  assert.equal(planDmoGraphicsRecovery(createDmoGraphicsRecovery(), 0, true).action, 'fallback');
});

test('each rebuild is lighter than the last', () => {
  let state = createDmoGraphicsRecovery();
  assert.equal(dmoGraphicsPixelScale(state), 1);
  assert.equal(dmoGraphicsShadowsAllowed(state), true);
  assert.equal([1, 2, 3].slice(0, dmoGraphicsExtraSpectators(state)).length, 3);
  let previous = 1;
  for (let i = 0; i < 3; i += 1) {
    state = planDmoGraphicsRecovery(state, i).state;
    assert.ok(dmoGraphicsPixelScale(state) < previous);
    previous = dmoGraphicsPixelScale(state);
  }
  assert.equal(dmoGraphicsShadowsAllowed(state), false);
  assert.equal(dmoGraphicsExtraSpectators(state), 0);
});

test('the court handles lost graphics and the simplified replay keeps the whole match', async () => {
  const court = await source('../components/DmoLiveCourt3D.tsx');
  const simple = await source('../components/DmoLiveCourt.tsx');
  assert.match(court, /addEventListener\('webglcontextlost', onContextLost\)/);
  assert.match(court, /forceContextLoss\(\)/);
  assert.match(court, /Try 3D again/);
  assert.match(simple, /const maxFrameSpan = fullReplay\s*\? Number\.POSITIVE_INFINITY/);
  assert.match(simple, /if \(fullReplay\) \{\s*setFeedStalled\(false\);/);
});
