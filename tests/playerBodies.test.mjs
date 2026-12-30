import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  bodyCornerWeights, bodySettingsFor, blendPlayerBody, parsePlayerBodyData,
} from '../components/DmoPlayerBodies.ts';

const dir = new URL('../public/models/dmo-humans/player-bodies/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('player-bodies.json', dir), 'utf8'));

async function bodyData(gender) {
  const bytes = await readFile(new URL(manifest.genders[gender].file, dir));
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return { manifest, ...parsePlayerBodyData(manifest, buffer) };
}

test('body corners blend like MakeHuman and always sum to one', () => {
  for (const [m, w] of [[0.5, 0.5], [0.75, 0.2], [1, 1], [0.6, 0.9]]) {
    const weights = bodyCornerWeights(m, w);
    assert.equal(weights.length, 6);
    assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  }
  assert.deepEqual(bodyCornerWeights(0.5, 0.5), [0, 1, 0, 0, 0, 0], 'average muscle and weight is one corner');
});

test('heavier-for-height players get more weight and muscle, lighter ones less', () => {
  for (const gender of ['male', 'female']) {
    const table = manifest.genders[gender].bmi;
    const light = bodySettingsFor(gender, 191, 70, table);
    const median = bodySettingsFor(gender, null, null, table);
    const heavy = bodySettingsFor(gender, 177, 82, table);
    assert.ok(light.weight < median.weight && median.weight < heavy.weight, `${gender} weight follows BMI`);
    assert.ok(light.muscle < heavy.muscle, `${gender} muscle follows BMI`);
    assert.ok(median.muscle >= 0.6, 'tour players are athletic');
  }
});

test('body files match the native player and blend into per-player shapes', async () => {
  for (const gender of ['male', 'female']) {
    const data = await bodyData(gender);
    assert.equal(data.fields.length, 6);
    const shape = blendPlayerBody(data, gender, 196, 98);
    assert.equal(shape.displacement.length, manifest.vertexCount * 3);
    assert.ok(shape.joints.has('pelvis') && shape.joints.has('hand_r'));
    const largest = shape.displacement.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    assert.ok(largest > 0.005 && largest < 0.15, `${gender} moves stay body-sized (${largest.toFixed(3)} m)`);
  }
  const head = await readFile(new URL('../public/models/dmo-humans/player-heads/player-heads.json', import.meta.url), 'utf8');
  assert.equal(JSON.parse(head).vertexCount, manifest.vertexCount, 'bodies and heads are made for the same model');
});
