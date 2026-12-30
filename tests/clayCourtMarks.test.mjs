import assert from 'node:assert/strict';
import test from 'node:test';
import { deriveLiveCourtFootworkEvents, deriveLiveCourtSkidMarks } from '../lib/liveCourtMotion.ts';
import { classifyDmoShotMovement } from '../lib/dmoShotMovement.mjs';

// Player one runs wide along the baseline at 6 m/s and stops dead; player two stands still.
const samples = [];
for (let frame = 0; frame <= 120; frame += 2) {
  const z = Math.min(frame, 40) / 60 * 600;
  samples.push({ frame, values: [0, 0, 100, -1180, z, 1180, 0] });
}

test('running on clay leaves a shoe print per step, alternating feet, plus the slide scuff', () => {
  const footwork = deriveLiveCourtFootworkEvents(samples, 60, { surface: 'clay', shotSlides: [] });
  const marks = deriveLiveCourtSkidMarks(samples, footwork, 60);
  const steps = marks.filter(mark => mark.kind === 'step');
  const slides = marks.filter(mark => mark.kind === 'slide');
  assert.ok(steps.length >= 2, `steps: ${steps.length}`);
  assert.equal(slides.length, 1, 'one slide as he stops');
  assert.ok(marks.every(mark => mark.player === 1), 'standing still leaves no prints');
  // Alternating feet sit either side of his line of running (x = -11.8 m).
  const sides = steps.map(mark => Math.sign(mark.x + 11.8));
  assert.ok(sides.includes(1) && sides.includes(-1));
});

test('an easy run to a ball within reach is not a slide', () => {
  const easy = { approachSpeed: 4, speedAfter: 0.5, reach: 1.1, ballHeight: 0.9, depth: 11 };
  assert.equal(classifyDmoShotMovement(easy, 'clay'), null);
  assert.equal(classifyDmoShotMovement({ ...easy, approachSpeed: 4.6, reach: 1.3 }, 'clay'), 'slide');
});
