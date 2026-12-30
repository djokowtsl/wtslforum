import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import * as THREE from 'three';

const require = createRequire(import.meta.url);
const { transformSync } = require('next/dist/build/swc');
async function load(path, overrides = {}) {
  const source = await readFile(new URL(`../${path}.ts`, import.meta.url), 'utf8');
  const { code } = transformSync(source, {
    jsc: { parser: { syntax: 'typescript' }, target: 'es2022' }, module: { type: 'commonjs' },
  });
  const module = { exports: {} };
  new Function('module', 'exports', 'require', code)(module, module.exports, n => overrides[n] ?? require(n));
  return module.exports;
}
const { DmoBundledGroundstroke } = await load('components/DmoBundledGroundstroke', {
  '@/lib/dmoBundledMotion.mjs': await import('../lib/dmoBundledMotion.mjs'),
});

function playerModel() {
  const model = new THREE.Group();
  const pelvis = new THREE.Bone(); pelvis.name = 'pelvis'; pelvis.position.set(0, 1, 0);
  const spine = new THREE.Bone(); spine.name = 'spine_01'; spine.position.set(0, 0.1, 0);
  pelvis.add(spine); model.add(pelvis);
  model.userData.bundledMotionModelHash = 'model-hash';
  return { model, spine };
}
const source = {
  schema: {
    format: 'WTM1', modelHash: 'model-hash', rigHash: 'ab'.repeat(32), pelvisIndex: 0,
    bones: ['pelvis', 'spine_01'],
    fixedPose: [{ p: { x: 0, y: 1, z: 0 } }, { p: { x: 0, y: 0.1, z: 0 } }],
  },
  clips: {},
};

test('recorded motions still play on a player whose body shape moved a joint', () => {
  const { model, spine } = playerModel();
  spine.userData.preBodyPosition = spine.position.toArray();
  spine.position.y += 0.012; // the MakeHuman body made this player's torso a little longer
  assert.doesNotThrow(() => new DmoBundledGroundstroke(model, new THREE.Group(), source));
});

test('recordings for a genuinely different rig are still refused', () => {
  const { model, spine } = playerModel();
  spine.position.y += 0.012;
  assert.throws(() => new DmoBundledGroundstroke(model, new THREE.Group(), source), /bind pose does not match/);
});
