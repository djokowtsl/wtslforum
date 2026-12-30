import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BVHLoader } from 'three/examples/jsm/loaders/BVHLoader.js';

const require = createRequire(import.meta.url);
const { transformSync } = require('next/dist/build/swc');
async function loadTs(file, overrides = {}) {
  const source = await readFile(new URL(file, import.meta.url), 'utf8');
  const { code } = transformSync(source, {
    jsc: { parser: { syntax: 'typescript' }, target: 'es2022' }, module: { type: 'commonjs' },
  });
  const module = { exports: {} };
  new Function('module', 'exports', 'require', code)(module, module.exports, (name) => overrides[name] ?? require(name));
  return module.exports;
}
const stadiumArchitectureApi = await loadTs('../components/DmoStadiumArchitecture.ts');
const venueApi = await loadTs('../lib/dmoVenue.ts');
const surfaceApi = await loadTs('../lib/te4DmoSurface.ts');
const crowdDensityApi = await loadTs('../lib/dmoCrowdDensity.ts');
const crowdClothingApi = await loadTs('../lib/dmoCrowdClothing.ts');
const crowdBrandingApi = await loadTs('../lib/dmoCrowdBranding.ts');
const liveCourtPlayerColorsApi = await loadTs('../lib/liveCourtPlayerColors.ts');
const characterAppearanceApi = await import('../lib/dmoCharacterAppearance.mjs');
const sceneApi = await loadTs('../components/DmoLiveCourt3DScene.ts', {
  './DmoCourtSurfaces': await loadTs('../components/DmoCourtSurfaces.ts'),
  '@/lib/dmoVenueCourtColors': await loadTs('../lib/dmoVenueCourtColors.ts'),
  './DmoStadiumArchitecture': stadiumArchitectureApi,
  '../lib/dmoVenue': venueApi,
  '../lib/liveCourtPlayerColors': liveCourtPlayerColorsApi,
  '@/lib/te4DmoSurface': surfaceApi,
  '@/lib/dmoCrowdDensity': crowdDensityApi,
  '@/lib/dmoCrowdClothing': crowdClothingApi,
  '@/lib/dmoCharacterAppearance.mjs': characterAppearanceApi,
});
const racketPose = await loadTs('../components/DmoRacketOrientation.ts');
const articulated = await loadTs('../components/DmoArticulatedHands.ts', { './DmoRacketOrientation': racketPose });
const nativeGrip = await loadTs('../components/DmoNativeGrip.ts');
const bundledMotionApi = await import('../lib/dmoBundledMotion.mjs');
const bundledGroundstroke = await loadTs('../components/DmoBundledGroundstroke.ts', {
  '@/lib/dmoBundledMotion.mjs': bundledMotionApi,
});
const capturedGroundstroke = await loadTs('../components/DmoCapturedGroundstroke.ts', {
  './DmoBundledGroundstroke': bundledGroundstroke,
  'three/examples/jsm/loaders/BVHLoader.js': { BVHLoader },
});
const capturedLocomotion = await import('../components/DmoCapturedLocomotion.ts');
const nativeKit = await loadTs('../components/DmoNativeKit.ts', {
  './DmoPlayerMaterials': await loadTs('../components/DmoPlayerMaterials.ts'),
});
const nativeFaceApi = await loadTs('../components/DmoNativeFaces.ts', {
  './DmoNativeKit': nativeKit,
});
const nativeTwist = await loadTs('../components/DmoNativeTwist.ts');
const nativePlayer = await loadTs('../components/DmoNativePlayer.ts', {
  './DmoRacketOrientation': racketPose, './DmoNativeGrip': nativeGrip, './DmoNativeKit': nativeKit,
  './DmoNativeTwist': nativeTwist,
  './DmoCapturedGroundstroke': capturedGroundstroke,
  './DmoCapturedLocomotion': capturedLocomotion,
});
const claudeNativePlayer = await loadTs('../components/DmoNativePlayerClaude.ts', {
  './DmoRacketOrientation': racketPose, './DmoNativeGrip': nativeGrip, './DmoNativeKit': nativeKit,
  './DmoNativeTwist': nativeTwist,
  './DmoCapturedGroundstroke': capturedGroundstroke,
  './DmoCapturedLocomotion': capturedLocomotion,
});
const humans = await loadTs('../components/DmoHumanModels.ts', {
  './DmoRacketOrientation': racketPose, './DmoArticulatedHands': articulated,
  './DmoNativePlayer': nativePlayer, './DmoNativePlayerClaude': claudeNativePlayer,
  './DmoNativeKit': nativeKit,
  '@/lib/dmoCrowdClothing': crowdClothingApi,
});
const crowdLodApi = await loadTs('../lib/dmoCrowdLod.ts');
const npcWardrobe = await loadTs('../components/DmoNpcWardrobe.ts');
const npcHands = await loadTs('../components/DmoNpcHands.ts');
const handBytes = await readFile(new URL('../public/models/dmo-humans/articulated-hand.glb', import.meta.url));
const handAsset = await new GLTFLoader().parseAsync(
  handBytes.buffer.slice(handBytes.byteOffset, handBytes.byteOffset + handBytes.byteLength), '',
);
await npcHands.prepareCrowdHandGeometry(handAsset.scene);
test('expanded tennis wardrobes keep gender-specific cuts and varied hair visible', async () => {
  assert.equal(nativeKit.ATP_PLAYER_KITS.length, 16);
  assert.equal(nativeKit.WTA_PLAYER_KITS.length, 16);
  assert.equal(new Set(nativeKit.ATP_PLAYER_KITS.map(kit => kit.shirtColor)).size, 16);
  assert.equal(new Set(nativeKit.WTA_PLAYER_KITS.map(kit => kit.shirtColor)).size, 16);
  assert.ok(new Set(nativeKit.ATP_PLAYER_KITS.map(kit => kit.maleHairStyle)).size >= 9);
  assert.ok(new Set(nativeKit.WTA_PLAYER_KITS.map(kit => kit.femaleHairStyle)).size >= 10);
  assert.ok(new Set(nativeKit.ATP_PLAYER_KITS.map(kit => kit.facialHair)).size >= 5);

  const menKit = nativeKit.ATP_PLAYER_KITS[2];
  const men = await nativePlayerTemplate('male');
  nativeKit.dressNativePlayer(men, menKit.shirtColor, false, menKit, 0);
  const menShirt = men.getObjectByName('native-tennis-shirt');
  assert.equal(men.userData.tennisKit.id, menKit.id);
  assert.equal(menShirt.material.color.getHex(), menKit.shirtColor);
  assert.ok(men.getObjectByName('native-tennis-shorts'));
  assert.equal(men.getObjectByName('native-tennis-skirt'), undefined);
  assert.ok(men.getObjectByName('native-player-hair-curl-1-0'));
  assert.ok(men.getObjectByName('native-tennis-shirt-yoke'));

  const womenKit = nativeKit.WTA_PLAYER_KITS[5];
  const women = await nativePlayerTemplate('female');
  nativeKit.dressNativePlayer(women, womenKit.shirtColor, true, womenKit, 0);
  const womenShirt = women.getObjectByName('native-tennis-shirt');
  const skirt = women.getObjectByName('native-tennis-skirt');
  assert.equal(women.userData.tennisKit.id, womenKit.id);
  assert.equal(womenShirt.userData.topStyle, womenKit.femaleTopStyle);
  assert.equal(skirt.geometry.parameters.height, womenKit.skirtLength);
  assert.ok(women.getObjectByName('native-player-hair-braid-left-1'));
  assert.ok(women.getObjectByName('native-player-hair-braid-right-1'));
  assert.equal(women.getObjectByName('native-player-facial-hair-1'), undefined);
  assert.ok(women.getObjectByName('native-tennis-shirt-yoke'));
});
const crowds = await loadTs('../components/DmoHumanCrowd.ts', {
  './DmoHumanModels': humans,
  './DmoLiveCourt3DScene': sceneApi,
  '../lib/dmoCrowdLod': crowdLodApi,
  '../lib/dmoCrowdClothing': crowdClothingApi,
  '../lib/dmoCrowdBranding': crowdBrandingApi,
  './DmoNativeFaces': nativeFaceApi,
  './DmoNpcWardrobe': npcWardrobe,
  './DmoNpcHands': npcHands,
});

test('seated NPC hands have compact palms, four fingers and a thumb per hand', () => {
  for (const applauding of [false, true]) {
    const geometry = npcHands.createSeatedCrowdHandsGeometry(applauding);
    assert.equal(geometry.userData.palms, 2);
    assert.equal(geometry.userData.fingers, 8);
    assert.equal(geometry.userData.thumbs, 2);
    assert.equal(geometry.userData.anatomicalHands, true);
    assert.ok(geometry.index.count / 3 < 1500, 'anatomical hand LOD stays bounded for an instanced crowd');
    assert.ok(Array.from(geometry.attributes.position.array).every(Number.isFinite));
    const copy = npcHands.createSeatedCrowdHandsGeometry(applauding);
    geometry.addGroup(0, geometry.index.count, 3);
    assert.equal(copy.groups.length, 0, 'material groups cannot mutate the cached hand template');
    for (const side of [-1, 1]) {
      const { wrist, tip } = npcHands.getSeatedCrowdHandTargets(side, applauding);
      const { normal, direction } = npcHands.getSeatedCrowdHandFrame(side, applauding);
      if (applauding) {
        assert.ok(normal.x * side < -0.99, 'clapping palms face the opposite hand');
        assert.ok(direction.y > 0.9, 'clapping fingers point upward');
      }
      if (!applauding) {
        assert.ok((tip.x - wrist.x) * side < -0.08, 'resting fingertips point toward the other hand across the lap');
        assert.ok(Math.abs(tip.y - wrist.y) < 0.01, 'resting fingers do not hang down beside the knees');
        assert.ok(normal.y < -0.99, 'resting palms lie down toward the lap');
      }
    }
    geometry.dispose();
    copy.dispose();
  }
});

// Parse the real rig and geometry in Node, omitting image decoding (verified in browser).
async function asset(gender, detail = 'player') {
  const source = await readFile(new URL(`../public/models/dmo-humans/${gender}-${detail}.glb`, import.meta.url));
  const n = source.readUInt32LE(12);
  const g = JSON.parse(source.toString('utf8', 20, 20 + n));
  assert.equal(g.skins.length, 1);
  assert.ok(g.skins[0].joints.length >= 24);
  assert.ok(source.length < 1_000_000);
  g.images = []; g.textures = []; g.materials = [];
  delete g.meshes[0].primitives[0].material;
  let json = Buffer.from(JSON.stringify(g));
  json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const header = Buffer.alloc(20);
  header.write('glTF'); header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + json.length + source.length - 20 - n, 8);
  header.writeUInt32LE(json.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
  const buffer = Buffer.concat([header, json, source.subarray(20 + n)]);
  const gltf = await new GLTFLoader().parseAsync(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength), '');
  return gltf.scene;
}

async function nativePlayerTemplate(gender) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const name = new URL(String(input), 'https://forum.test').pathname.split('/').pop();
    const filename = name === 'native-player.glb' || name?.endsWith('.bvh')
      ? name
      : null;
    if (!filename) throw new Error(`Unexpected native player asset: ${String(input)}`);
    const bytes = await readFile(new URL(`../public/models/dmo-humans/${filename}`, import.meta.url));
    return new Response(bytes);
  };
  try {
    return await humans.loadHumanModel(gender, 'player', new AbortController().signal);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function articulatedHandAsset() {
  const bytes = await readFile(new URL('../public/models/dmo-humans/articulated-hand.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '',
  );
  return gltf.scene;
}

const close = (actual, expected) => assert.ok(actual.distanceTo(expected) < 0.00001,
  `${actual.toArray()} differs from ${expected.toArray()}`);
// Joint locations alone miss stretched skinned feet and toes beyond the targets.
function skinnedRegionBounds(model, space, bonePattern) {
  const bounds = new THREE.Box3();
  let count = 0;
  model.updateMatrixWorld(true);
  model.traverse((object) => {
    if (!object.isSkinnedMesh) return;
    object.skeleton.update();
    const { position, skinWeight, skinIndex } = object.geometry.attributes;
    const visible = object.geometry.index ? new Set(object.geometry.index.array) : null;
    for (let i = 0; i < position.count; i++) {
      if (visible && !visible.has(i)) continue;
      let dominant = 0;
      for (let j = 1; j < 4; j++) {
        if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, dominant)) dominant = j;
      }
      if (!bonePattern.test(object.skeleton.bones[skinIndex.getComponent(i, dominant)].name)) continue;
      const point = object.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(object.matrixWorld);
      bounds.expandByPoint(space.worldToLocal(point));
      count++;
    }
  });
  assert.ok(count > 20, 'check a real skinned surface, not an empty or mocked joint set');
  return bounds;
}
function footwearBounds(space, prefix) {
  const bounds = new THREE.Box3();
  for (const side of ['left', 'right']) {
    const shoe = space.getObjectByName(`${prefix}-shoe-${side}`);
    assert.ok(shoe?.isMesh, `${prefix} needs both visible shoes`);
    shoe.geometry.computeBoundingBox();
    shoe.updateMatrix();
    bounds.union(shoe.geometry.boundingBox.clone().applyMatrix4(shoe.matrix));
  }
  return bounds;
}
const handCanonical = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0),
));

test('recorded volley clips are compact, parsed, and attributed share-alike derivatives', async () => {
  const manifest = JSON.parse(await readFile(
    new URL('../public/models/dmo-humans/provenance.json', import.meta.url),
  ));
  for (const filename of ['tennis-volley-forehand.bvh', 'tennis-volley-backhand.bvh']) {
    const bytes = await readFile(new URL(`../public/models/dmo-humans/${filename}`, import.meta.url));
    const parsed = new BVHLoader().parse(bytes.toString('utf8'));
    const provenance = manifest.find(entry => entry.filename === filename);
    assert.ok(provenance, `${filename} has no provenance entry`);
    assert.equal(provenance.bytes, bytes.byteLength);
    assert.equal(provenance.license, 'CC BY-SA 3.0');
    assert.match(provenance.source, /jdpulgarin\/Tennis-MoCap/);
    assert.equal(parsed.clip.tracks[0].times.length, 51);
    assert.ok(Math.abs(parsed.clip.tracks[0].times[23] - 0.92) < 1e-6,
      'the existing excerpt retains its 25 Hz sample spacing');
    assert.equal(parsed.skeleton.bones.find(bone => bone.name === 'RightWrist')?.name, 'RightWrist');
    assert.ok(bytes.byteLength < 50_000, 'only the selected motion excerpt is shipped');
  }
});

test('seated spectator leg bones scale to their seat targets instead of hanging below them', async () => {
  const model = await asset('male', 'crowd');
  const space = new THREE.Group();
  space.add(model);
  const pose = new humans.HumanPose(model, space);
  const upperLeg = model.getObjectByName('LeftUpLeg');
  const lowerLeg = model.getObjectByName('LeftLeg');
  assert.ok(upperLeg && lowerLeg);
  const upperBone = upperLeg.children.find((child) => child instanceof THREE.Bone);
  const lowerBone = lowerLeg.children.find((child) => child instanceof THREE.Bone);
  assert.ok(upperBone && lowerBone);
  const targets = sceneApi.getSeatedCrowdLegTargets(1);
  const vector = (point) => new THREE.Vector3(...point);
  const hip = vector(targets.hip);
  const knee = vector(targets.knee);
  const ankle = vector(targets.ankle);
  const toe = vector(targets.toe);
  const placedSegmentLength = (parent, child) => {
    const first = parent.getWorldPosition(new THREE.Vector3());
    const second = child.getWorldPosition(new THREE.Vector3());
    space.worldToLocal(first);
    space.worldToLocal(second);
    return first.distanceTo(second);
  };
  pose.begin();
  pose.place('Hips', hip);
  pose.place('LeftUpLeg', hip, knee);
  pose.place('LeftLeg', knee, ankle);
  pose.place('LeftFoot', ankle, toe);
  pose.finish();
  const fittedUpperLength = placedSegmentLength(upperLeg, upperBone);
  const fittedLowerLength = placedSegmentLength(lowerLeg, lowerBone);
  assert.ok(Math.abs(fittedUpperLength - hip.distanceTo(knee)) < 1e-4,
    `upper leg ${fittedUpperLength} vs ${hip.distanceTo(knee)}; scale ${upperLeg.scale.toArray()}, source ${upperBone.position.toArray()}`);
  assert.ok(Math.abs(fittedLowerLength - knee.distanceTo(ankle)) < 1e-4,
    `lower leg ${fittedLowerLength} vs ${knee.distanceTo(ankle)}; scale ${lowerLeg.scale.toArray()}, source ${lowerBone.position.toArray()}`);
});

test('NPC torso aiming never stretches branching spine or shoulder bones', async () => {
  const model = await asset('male', 'crowd');
  const space = new THREE.Group();
  space.add(model);
  const names = ['Spine02', 'Spine01', 'Spine', 'LeftShoulder', 'RightShoulder', 'neck'];
  const original = new Map(names.map(name => [name, model.getObjectByName(name).scale.clone()]));
  const pose = new humans.HumanPose(model, space);
  pose.begin();
  names.forEach((name, i) => pose.place(name,
    new THREE.Vector3(0, 0.5 + i * 0.1, 0), new THREE.Vector3(0, 1.3, 0)));
  pose.finish();
  names.forEach(name => assert.deepEqual(model.getObjectByName(name).scale.toArray(), original.get(name).toArray(),
    `${name} must retain its bind scale instead of stretching the whole upper body`));
});

for (const gender of ['male', 'female']) test(`${gender}: NPCs replace bare feet and cover torso, hips and legs`, async () => {
  const model = await asset(gender, 'crowd');
  let mesh;
  model.traverse(object => { if (object.isSkinnedMesh) mesh = object; });
  mesh.geometry = mesh.geometry.clone();
  assert.ok(npcWardrobe.stripBareFeet(mesh.geometry) > 30, 'remove real source barefoot triangles');
  const index = mesh.geometry.index, positions = mesh.geometry.getAttribute('position');
  for (let i = 0; i < index.count; i += 3) {
    assert.ok(Math.max(...[0,1,2].map(c => positions.getY(index.getX(i+c)))) >= 0.115);
  }
  npcWardrobe.dressNpc(mesh, 0x9b4840, [0.6, 0.4, 0.3]);
  assert.equal(mesh.geometry.groups.length, 3);
  assert.ok(mesh.geometry.groups.every(group => group.count > 90), 'skin, full shirt, and trousers all have visible triangles');
  assert.equal(mesh.material[1].color.getHex(), 0x9b4840);
  assert.equal(mesh.material[1].map, null, 'the old crop-top atlas cannot leave the torso uncovered');
});

test('NPC renderer uses distinct source heads and keeps a balanced gender mix', async () => {
  const source = await readFile(new URL('../components/DmoLiveCourt3D.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /createNativeFaceSet|disposeNativeFaceSet/);
  const appearances = Array.from({length: 100}, (_, index) => sceneApi.getCrowdAppearance(index));
  assert.equal(appearances.filter(item => item.gender === 'female').length, 50);
  assert.equal(appearances.filter(item => item.gender === 'male').length, 50);
});

for (const gender of ['male', 'female']) for (const detail of ['crowd', 'player']) {
  test(`${gender} ${detail}: seated staff skin stays compact and umpire soles fit the footrest`, async () => {
    const scene = new THREE.Scene();
    const fixtures = sceneApi.buildCourtFixtures(scene);
    const crowd = sceneApi.buildCrowd(scene);
    const template = await asset(gender, detail);
    crowds.attachHumanCourtStaff(scene, fixtures, [template, template], crowd, template);
    const chair = scene.getObjectByName('wtsl-umpire-chair');
    const umpire = scene.getObjectByName('wtsl-detailed-umpire');
    const bar = scene.getObjectByName('wtsl-umpire-foot-bar');
    const barTop = bar.position.y + bar.geometry.parameters.height / 2;
    const feet = footwearBounds(chair, 'wtsl-umpire');
    assert.ok(feet.min.y >= barTop - 0.025 && feet.min.y <= barTop + 0.025,
      `actual soles (${feet.min.y}) must meet the bar (${barTop}), not just the toe bones`);
    assert.ok(feet.max.z < 0.55 && feet.max.z - feet.min.z < 0.35,
      `umpire feet/toes must not stretch forward like extra shins: ${feet.min.z}..${feet.max.z}`);
    const umpireLegs = skinnedRegionBounds(umpire, chair, /Leg|Foot|ToeBase/);
    assert.ok(1.34 - umpireLegs.min.y < 0.44, 'actual leg surfaces stay near the seat');
    for (const index of [1, 2]) {
      const coach = scene.getObjectByName(`wtsl-court-coach-${index}`);
      const space = scene.getObjectByName(`wtsl-coach-space-${index}`);
      const legs = skinnedRegionBounds(coach, space, /Leg|Foot|ToeBase/);
      assert.ok(legs.min.y > -0.07 && 0.4 - legs.min.y < 0.47,
        `front-row coach ${index} must not dangle below its row: lowest skin ${legs.min.y}`);
      const coachFeet = footwearBounds(space, `wtsl-court-coach-${index}`);
      assert.ok(coachFeet.max.z - coachFeet.min.z < 0.35, 'coach feet retain normal proportions');
    }
  });
}

test('one-handed backhand clip is loadable and carries its share-alike attribution', async () => {
  const manifest = JSON.parse(await readFile(
    new URL('../public/models/dmo-humans/provenance.json', import.meta.url),
  ));
  const bytes = await readFile(new URL(
    '../public/models/dmo-humans/tennis-backhand-one.bvh',
    import.meta.url,
  ));
  const parsed = new BVHLoader().parse(bytes.toString('utf8'));
  const provenance = manifest.find(entry => entry.filename === 'tennis-backhand-one.bvh');
  assert.ok(provenance);
  assert.equal(provenance.bytes, bytes.byteLength);
  assert.equal(provenance.license, 'CC-BY-SA-3.0');
  assert.match(provenance.source, /astrejos_Reves\.bvh/);
  assert.equal(parsed.skeleton.bones.find(bone => bone.name === 'RightWrist')?.name, 'RightWrist');
  assert.ok(parsed.clip.duration > 5.66, 'the inferred contact time must be inside the recording');
});

for (const gender of ['male', 'female']) test(`${gender}: continuous native body retains wrists, clothes and segment lengths`, async () => {
    const template = await nativePlayerTemplate(gender);
    const bytes = await readFile(new URL('../public/models/dmo-humans/native-player.glb', import.meta.url));
    assert.ok(bytes.length < 1_200_000);
  let source;
  template.traverse(o => { if (o instanceof THREE.SkinnedMesh) source = o.geometry.getAttribute('position').array.slice(); });
  const rig = sceneApi.makePlayer(0x275c77, 0x333333, gender === 'female');
  rig.root.position.set(2, 0, -3); rig.root.rotation.y = 0.7;
  sceneApi.poseLimb(rig.leftArm, new THREE.Vector3(0.23, 1.44, 0), new THREE.Vector3(0.3, 1.18, 0.05));
  sceneApi.poseLimb(rig.leftForearm, new THREE.Vector3(0.3, 1.18, 0.05), new THREE.Vector3(0.39, 1.1, 0.06));
  sceneApi.poseLimb(rig.rightArm, new THREE.Vector3(-0.23, 1.44, 0), new THREE.Vector3(-0.2, 1.18, 0.05));
  sceneApi.poseLimb(rig.rightForearm, new THREE.Vector3(-0.2, 1.18, 0.05), new THREE.Vector3(-0.39, 1.1, 0.06));
  for (const [thigh, calf, x] of [[rig.leftLeg, rig.leftCalf, -0.13], [rig.rightLeg, rig.rightCalf, 0.13]]) {
    sceneApi.poseLimb(thigh, new THREE.Vector3(x, 0.9, 0), new THREE.Vector3(x, 0.5, 0.04));
    sceneApi.poseLimb(calf, new THREE.Vector3(x, 0.5, 0.04), new THREE.Vector3(x, 0.13, 0));
  }
  const attached = humans.attachHumanPlayer(template, rig, 0x275c77);
  const { pose, grips } = attached;
  const brands = nativeKit.KIT_SPORTSWEAR_BRANDS;
  assert.equal(attached.model.getObjectByName('native-tour-mark-1').userData.inventedLabel,
    brands[nativeKit.BROADCAST_PLAYER_KITS[0].brand].name);
  assert.ok(attached.model.getObjectByName('native-player-headband-1'));
  assert.ok(attached.model.getObjectByName('native-player-swept-hair-1'));
  const apparelPatch = attached.model.getObjectByName('native-apparel-patch');
  assert.ok(apparelPatch?.geometry.parameters.width >= 0.09 && apparelPatch.geometry.parameters.width <= 0.13,
    'the invented maker logo is a chest-logo size: readable on broadcast without becoming a placard');
  assert.equal(apparelPatch.parent.name, 'native-tour-mark-1');
  assert.equal(attached.model.getObjectByName('native-tennis-sweatband-1').parent.parent.name, 'hand_r');
  assert.equal(attached.model.getObjectByName('native-sports-watch-face-1').parent.parent.name, 'hand_l');
  const alternateKitRig = sceneApi.makePlayer(0xc7baa2, 0x35413d);
  const alternateKit = humans.attachHumanPlayer(
    template, alternateKitRig, 0xc7baa2, undefined, undefined, nativeKit.BROADCAST_PLAYER_KITS[1], 1,
  );
  assert.equal(alternateKit.model.getObjectByName('native-tour-mark-2').userData.inventedLabel,
    brands[nativeKit.BROADCAST_PLAYER_KITS[1].brand].name);
  if (gender === 'female') {
    assert.ok(alternateKit.model.getObjectByName('native-player-ponytail-2'));
    assert.ok(alternateKit.model.getObjectByName('native-player-hair-tie-2'));
    assert.equal(alternateKit.model.getObjectByName('native-player-facial-hair-2'), undefined,
      'WTA styling must never inherit the ATP beard option');
  } else {
    assert.equal(alternateKit.model.getObjectByName('native-player-facial-hair-2').userData.facialHair, 'short-beard');
    assert.ok(alternateKit.model.getObjectByName('native-player-facial-hair-2-1'), 'a short beard comes with a moustache');
    assert.equal(alternateKit.model.getObjectByName('native-player-ponytail-2'), undefined);
  }
  assert.ok(alternateKit.model.getObjectByName('native-tennis-sweatband-2'));
  assert.ok(alternateKit.model.getObjectByName('native-sports-watch-face-2'));
  // 53 native joints plus one roll-helper per upper arm, forearm and thigh.
  assert.equal([...pose.bones.keys()].filter(name => !name.includes('_twist_')).length, 53);
  assert.equal([...pose.bones.keys()].filter(name => name.includes('_twist_')).length, 6);
  assert.ok(pose.rest.get('spine_03').direction.y > 0.9,
    'upper spine must aim through the neck, not its first clavicle child');
  assert.equal(rig.root.getObjectByName('articulated-right-hand'), undefined);
  const nativeBody = attached.model.getObjectByName('Avery_|_anatomical_body');
  const nativePositions = nativeBody.geometry.getAttribute('position').array;
  const templateBody = template.getObjectByName('Avery_|_anatomical_body');
  assert.deepEqual(templateBody.geometry.getAttribute('position').array, source,
    'female shaping must not mutate the shared source asset');
  assert.equal(nativePositions.length, source.length, 'body shaping must preserve the source topology');
  if (gender === 'female') {
    const skinIndex = templateBody.geometry.getAttribute('skinIndex');
    const skinWeight = templateBody.geometry.getAttribute('skinWeight');
    const torsoBones = new Set(templateBody.skeleton.bones
      .map((bone, index) => /^(pelvis|spine_0[123])$/.test(bone.name) ? index : -1)
      .filter(index => index >= 0));
    const torsoInfluence = vertex => {
      let weight = 0;
      for (let k = 0; k < 4; k++) {
        if (torsoBones.has(skinIndex.getComponent(vertex, k))) weight += skinWeight.getComponent(vertex, k);
      }
      return weight;
    };
    const meanAbsX = (values, minY, maxY) => {
      let total = 0, count = 0;
      for (let i = 0; i < values.length; i += 3) {
        if (values[i + 1] >= minY && values[i + 1] <= maxY
          && torsoInfluence(i / 3) >= 0.2) {
          total += Math.abs(values[i]);
          count++;
        }
      }
      return total / Math.max(1, count);
    };
    const hipWidthBefore = meanAbsX(source, 0.82, 1.0);
    const hipWidthAfter = meanAbsX(nativePositions, 0.82, 1.0);
    const waistWidthBefore = meanAbsX(source, 1.04, 1.16);
    const waistWidthAfter = meanAbsX(nativePositions, 1.04, 1.16);
    assert.ok(hipWidthAfter > hipWidthBefore * 1.06,
      `WTA hips should have a fuller athletic silhouette (${hipWidthBefore} -> ${hipWidthAfter})`);
    assert.ok(waistWidthAfter < waistWidthBefore * 0.98,
      `WTA waist should taper more than the male rig (${waistWidthBefore} -> ${waistWidthAfter})`);
    let greatestChestProjection = 0;
    for (let i = 0; i < source.length; i += 3) {
      if (source[i + 1] > 1.17 && source[i + 1] < 1.32
        && source[i + 2] > 0.04 && Math.abs(source[i]) < 0.12) {
        greatestChestProjection = Math.max(greatestChestProjection, nativePositions[i + 2] - source[i + 2]);
      }
    }
    assert.ok(greatestChestProjection > 0.03, 'WTA chest shaping should add a modest bust contour under the shirt');
  } else {
    assert.deepEqual(nativePositions, source, 'the standard body remains unchanged');
  }
  assert.ok(attached.model.getObjectByName('native-tennis-shirt').geometry.index.count > 100);
  assert.ok(attached.model.getObjectByName('native-tennis-shorts').geometry.index.count > 100);
  const shirtGarment = attached.model.getObjectByName('native-tennis-shirt');
  if (gender === 'female') {
    const skirt = attached.model.getObjectByName('native-tennis-skirt');
    const waistband = attached.model.getObjectByName('native-tennis-skirt-waistband');
    const compressionShorts = attached.model.getObjectByName('native-tennis-shorts');
    const ponytail = attached.model.getObjectByName('native-player-ponytail-1');
    assert.ok(skirt);
    assert.ok(waistband?.userData.overlapsTorsoAndSkirt,
      'the fitted waistband bridges the shirt hem and skirt top');
    assert.equal(skirt.geometry.parameters.height, 0.16, 'WTA skirts should end higher on the thigh');
    assert.equal(skirt.geometry.parameters.radiusBottom, 0.27, 'WTA skirts should follow the fuller hip silhouette');
    assert.equal(shirtGarment.userData.sleeveEndFraction, 0.06, 'WTA shirts should use tank-top shoulder coverage');
    compressionShorts.geometry.computeBoundingBox();
    assert.ok(compressionShorts.geometry.boundingBox.min.y > 0.7,
      'WTA compression shorts should stop beneath the skirt instead of extending down the thighs');
    assert.ok(ponytail, 'both WTA players should have long tied-back hair');
    ponytail.geometry.computeBoundingBox();
    assert.ok(ponytail.geometry.boundingBox.max.y - ponytail.geometry.boundingBox.min.y > 0.29);
    assert.ok(ponytail.geometry.boundingBox.max.z < 0,
      'the long ponytail stays behind the head');
    assert.equal(attached.model.getObjectByName('native-player-front-lock-left-1'), undefined);
    assert.equal(attached.model.getObjectByName('native-player-front-lock-right-1'), undefined);
    assert.ok(attached.model.getObjectByName('native-wta-earring-left-1'));
    assert.equal(attached.model.getObjectByName('native-wta-lip-tint-1'), undefined, 'lip colour is painted on the skin now');
  } else {
    assert.equal(shirtGarment.userData.sleeveEndFraction, 0.46, 'standard kit sleeves should remain unchanged');
    assert.equal(attached.model.getObjectByName('native-wta-earring-left-1'), undefined);
  }
  {
    // Regression: the shirt must cover the shoulder tops (bind y 1.38-1.43 m)
    // and must stop at the neck base (never the face).
    const shirt = attached.model.getObjectByName('native-tennis-shirt').geometry.getAttribute('position');
    let shoulderTop = 0, aboveNeck = 0;
    for (let i = 0; i < shirt.count; i++) {
      const x = Math.abs(shirt.getX(i)), y = shirt.getY(i);
      if (x > 0.1 && x < 0.2 && y > 1.39) shoulderTop++;
      if (y > 1.47) aboveNeck++;
    }
    assert.ok(shoulderTop > 20, 'shirt leaves the shoulder tops bare');
    assert.equal(aboveNeck, 0, 'shirt climbs above the neck base');
  }
  attached.model.traverse(o => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    assert.equal(o.skeleton, nativeBody.skeleton, 'garments share the complete body skeleton');
    const weights = o.geometry.getAttribute('skinWeight');
    for (let i = 0; i < weights.count; i += 17) {
      assert.ok(Math.abs(weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i) - 1) < 1e-4,
        'clipped garment edges must retain normalized skin weights');
    }
  });
  const offsets = new Map([...pose.bones].map(([name, bone]) => [name, bone.position.clone()]));
  for (const handedness of ['right', 'left']) for (const twoHanded of [false, true]) for (const angle of [0, 0.6, -0.8, 1.4]) {
    rig.root.userData.dominantHandedness = handedness;
    rig.root.userData.twoHandedGrip = twoHanded;
    const side = handedness === 'right' ? 'r' : 'l';
    rig.racket.position.set(side === 'r' ? -0.39 : 0.39, 1.12 + Math.sin(angle) * 0.2, 0.06);
    rig.racket.quaternion.setFromEuler(new THREE.Euler(0.42 + angle, angle * 0.2, 0.12));
    const requestedGrip = rig.racket.position.clone();
    attached.update();
    const actualGrip = rig.root.worldToLocal(grips[side].hand.localToWorld(grips[side].centre.clone()));
    // The racket is carried by the hand, and the hand still reaches the requested grip.
    close(actualGrip, rig.racket.position);
    // (one test pose sits 0.21 m from the shoulder, tighter than an elbow can fold around a held racket)
    assert.ok(actualGrip.distanceTo(requestedGrip) < 0.05, `${handedness} grip missed the requested racket position`);
    for (const [name, bone] of pose.bones) {
      assert.ok(bone.position.distanceTo(offsets.get(name)) < 1e-8, `${name}: native segment was stretched`);
      assert.ok(bone.matrixWorld.elements.every(Number.isFinite));
    }
  }
  for (const crouch of [0, 0.15, 0.3]) {
    rig.hip.position.y = 0.9 - crouch;
    rig.head.position.y = 1.73 - crouch * 1.7;
    attached.update();
    assert.ok(pose.point('head').y > pose.point('spine_03').y + 0.05,
      'serving and crouching must not fold the neck back into the shirt');
  }
  rig.body.rotation.set(0.28, -0.42, 0.2);
  attached.update();
  const bodyWorld = rig.root.getWorldQuaternion(new THREE.Quaternion());
  for (const name of ['spine_01', 'spine_02', 'spine_03']) {
    const expected = bodyWorld.clone().multiply(rig.body.quaternion).multiply(pose.rest.get(name).rotation);
    const actual = pose.bones.get(name).getWorldQuaternion(new THREE.Quaternion());
    assert.ok(actual.angleTo(expected) < 1e-5,
      `${name}: native torso must retain the DMO full-body lean and turn`);
  }
  for (const side of ['l', 'r']) for (const finger of ['index', 'middle', 'ring', 'pinky']) {
    grips[side].setClosed(true);
    const points = [1, 2, 3].map(i =>
      grips[side].hand.worldToLocal(pose.bones.get(`${finger}_0${i}_${side}`).getWorldPosition(new THREE.Vector3())));
    for (let i = 0; i < 2; i++) for (const t of [0.25, 0.5, 0.75, 1]) {
      const delta = points[i].clone().lerp(points[i + 1], t).sub(grips[side].centre);
      const radius = delta.addScaledVector(grips[side].shaft,
        -THREE.MathUtils.clamp(delta.dot(grips[side].shaft), -0.045, 0.135)).length();
      assert.ok(radius >= 0.019, `${side} ${finger}: finger bone crosses the handle`);
    }
  }
});

test('retargeted limb directions match the capture rather than its first-frame deltas', async () => {
  const template = await nativePlayerTemplate('male');
  const rig = sceneApi.makePlayer(0x275c77, 0x333333);
  const attached = humans.attachHumanPlayer(template, rig, 0x275c77);
  const sources = Object.fromEntries(await Promise.all([
    'forehand', 'backhand', 'serve', 'smash', 'volley-forehand', 'volley-backhand',
  ].map(async stroke => {
    const filename = stroke === 'smash' ? 'tennis-smash-jarua.bvh' : `tennis-${stroke}.bvh`;
    return [stroke, await readFile(new URL(`../public/models/dmo-humans/${filename}`, import.meta.url), 'utf8')];
  })));
  attached.pose.reset();
  const capture = new capturedGroundstroke.DmoCapturedGroundstroke(attached.model, rig.root, attached.pose.rest, sources);
  const contact = {
    forehand: 13.4,
    backhand: 9.28,
    serve: 2.56,
    'volley-forehand': 0.92,
    'volley-backhand': 0.90,
  };
  for (const stroke of ['forehand', 'backhand', 'serve', 'volley-forehand', 'volley-backhand']) {
    const source = new BVHLoader().parse(sources[stroke]);
    const mixer = new THREE.AnimationMixer(source.skeleton.bones[0]);
    mixer.clipAction(source.clip).play();
    for (const handedness of ['right', 'left']) for (const deltaSeconds of [-0.3, 0, 0.3]) {
      attached.pose.reset();
      capture.apply({ stroke, deltaSeconds, weight: 1, handedness, rootOffset: false });
      mixer.setTime(contact[stroke] + deltaSeconds);
      source.skeleton.bones[0].updateMatrixWorld(true);
      for (const [a, b, c, d] of [
        ['upperarm_l', 'lowerarm_l', 'LeftShoulder', 'LeftElbow'],
        ['lowerarm_r', 'hand_r', 'RightElbow', 'RightWrist'],
        ['thigh_l', 'calf_l', 'LeftHip', 'LeftKnee'],
        ['calf_r', 'foot_r', 'RightKnee', 'RightAnkle'],
        ['neck_01', 'head', 'Neck', 'Head'],
      ]) {
        const name = n => handedness === 'left' ? n.replace(/Left|Right/g, s => s === 'Left' ? 'Right' : 'Left') : n;
        const position = n => source.skeleton.bones.find(bone => bone.name === name(n))
          .getWorldPosition(new THREE.Vector3());
        const expected = position(d).sub(position(c)).normalize();
        if (handedness === 'left') expected.x *= -1;
        const actual = attached.pose.point(b).sub(attached.pose.point(a)).normalize();
        assert.ok(actual.dot(expected) > 0.999, `${stroke}/${handedness}/${deltaSeconds}: ${a} must follow capture axes`);
      }
    }
  }
});

test('the default live player uses the corrected free-arm plane instead of legacy elbow hints', async () => {
  const template = await nativePlayerTemplate('male');
  for (const handedness of ['right', 'left']) {
    const rig = sceneApi.makePlayer(0x275c77, 0x203d48);
    rig.root.userData.dominantHandedness = handedness;
    rig.root.userData.relaxedCarry = 1;
    const attached = humans.attachHumanPlayer(template, rig, 0x275c77);
    const support = handedness === 'right' ? 'l' : 'r';
    const sign = support === 'l' ? 1 : -1;
    const arm = support === 'l' ? rig.leftArm : rig.rightArm;
    const forearm = support === 'l' ? rig.leftForearm : rig.rightForearm;
    const shoulder = new THREE.Vector3(sign * 0.23, 1.44, 0);
    const wrist = new THREE.Vector3(sign * 0.22, 0.78, 0.05);
    const results = [];
    for (const legacyElbow of [
      new THREE.Vector3(sign * 0.6, 1.35, 0.2),
      new THREE.Vector3(sign * 0.25, 1.1, -0.1),
    ]) {
      sceneApi.poseLimb(arm, shoulder, legacyElbow);
      sceneApi.poseLimb(forearm, legacyElbow, wrist);
      attached.update();
      results.push(attached.pose.point(`lowerarm_${support}`).clone());
    }
    assert.ok(results[0].distanceTo(results[1]) < 1e-6,
      `${handedness}: the production default must ignore the old flared elbow hint`);
  }
});

test('the default live player applies recorded ready and locomotion arms', async () => {
  assert.equal(claudeNativePlayer.serveTossTuckWeight(42, 1), 1);
  assert.ok(claudeNativePlayer.serveTossTuckWeight(53, 1) > 0.2);
  assert.equal(claudeNativePlayer.serveTossTuckWeight(62, 1), 0);
  const template = await nativePlayerTemplate('male');
  const rig = sceneApi.makePlayer(0x275c77, 0x203d48);
  rig.root.userData.dominantHandedness = 'right';
  rig.root.userData.twoHandedGrip = false;
  rig.root.userData.supportHoldWeight = 0;
  const attached = humans.attachHumanPlayer(template, rig, 0x275c77);
  const armNames = ['clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l',
    'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r'];
  const rotations = () => new Map(armNames.map(name => [
    name, attached.pose.bones.get(name).quaternion.clone(),
  ]));

  rig.root.userData.readyArms = 1;
  rig.root.userData.readyTime = 0.3;
  attached.update();
  const readyPose = rotations();

  rig.root.userData.readyArms = 0;
  rig.root.userData.locomotionArms = 1;
  rig.root.userData.locomotionArmsSpeed = 1.3;
  rig.root.userData.locomotionPhase = 0.1;
  attached.update();
  const walkPoseA = rotations();
  rig.root.userData.locomotionPhase = 0.55;
  attached.update();
  const walkPoseB = rotations();

  assert.ok(armNames.some(name => readyPose.get(name).angleTo(walkPoseA.get(name)) > 0.02),
    'the default Claude player must use the recorded ready stance');
  assert.ok(armNames.some(name => walkPoseA.get(name).angleTo(walkPoseB.get(name)) > 0.02),
    'the default Claude player must follow the recorded step cycle');

  rig.root.userData.dominantHandedness = 'left';
  rig.root.userData.locomotionArms = 0;
  rig.root.userData.readyArms = 1;
  attached.update();
  const leftReadyPose = rotations();
  assert.ok(armNames.some(name => readyPose.get(name).angleTo(leftReadyPose.get(name)) > 0.02),
    'left-handed players must use the mirrored ready recording');
  rig.root.userData.readyArms = 0;
  rig.root.userData.locomotionArms = 1;
  rig.root.userData.locomotionPhase = 0.1;
  attached.update();
  const leftWalkPoseA = rotations();
  rig.root.userData.locomotionPhase = 0.55;
  attached.update();
  const leftWalkPoseB = rotations();
  assert.ok(armNames.some(name => leftWalkPoseA.get(name).angleTo(leftWalkPoseB.get(name)) > 0.02),
    'left-handed players must follow the mirrored recorded step cycle');
});

test('native grip survives repeated full-body resets and shoes use bind-relative axes', async () => {
  const template = await nativePlayerTemplate('male');
  for (const handedness of ['right', 'left']) {
    const rig = sceneApi.makePlayer(0x275c77, 0x333333);
    rig.root.userData.dominantHandedness = handedness;
    const attached = humans.attachHumanPlayer(template, rig, 0x275c77);
    const side = handedness === 'right' ? 'r' : 'l';
    const names = [...attached.pose.bones.keys()].filter(name =>
      /^(index|middle|ring|pinky|thumb)_/.test(name) && name.endsWith(`_${side}`));
    attached.grips[side].setClosed(true);
    const closed = names.map(name => attached.pose.bones.get(name).quaternion.clone());
    assert.ok(names.some((name, i) =>
      closed[i].angleTo(attached.pose.rest.get(name).local) > 0.1),
    'closed fingers must differ from the open bind pose');
    for (const stroke of [null, 'forehand', 'backhand', 'serve', null]) {
      rig.root.userData.groundstrokePlayback = stroke
        ? { stroke, deltaSeconds: 0, weight: 1, handedness, rootOffset: false }
        : undefined;
      for (let frame = 0; frame < 3; frame++) {
        attached.update();
        names.forEach((name, i) => assert.ok(
          attached.pose.bones.get(name).quaternion.toArray().every((value, j) =>
            Math.abs(value - closed[i].toArray()[j]) < 1e-9),
          `${stroke}/${handedness}/${frame}: pose reset must not reopen ${name}`,
        ));
        for (const [shoe, name] of [[rig.leftShoe, 'foot_r'], [rig.rightShoe, 'foot_l']]) {
          const expected = rig.root.getWorldQuaternion(new THREE.Quaternion()).invert()
            .multiply(attached.pose.bones.get(name).getWorldQuaternion(new THREE.Quaternion()))
            .multiply(attached.pose.rest.get(name).rotation.clone().invert()).normalize();
          assert.ok(shoe.quaternion.angleTo(expected) < 1e-6, 'shoes must remove the foot bind rotation');
          if (!stroke) assert.ok(shoe.quaternion.angleTo(new THREE.Quaternion()) < 1e-6,
            'neutral feet must leave the horizontal shoe geometry flat');
        }
      }
    }
  }
});

test('captured strokes and volleys animate the full body for either handedness', async () => {
  const template = await nativePlayerTemplate('male');
  const rig = sceneApi.makePlayer(0x275c77, 0x333333);
  const attached = humans.attachHumanPlayer(template, rig, 0x275c77);
  const inspected = ['spine_03', 'neck_01', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r',
    'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'];
  for (const stroke of [
    'forehand', 'backhand', 'serve', 'volley-forehand', 'volley-backhand',
  ]) {
    for (const handedness of ['right', 'left']) {
      rig.root.userData.dominantHandedness = handedness;
      rig.root.userData.groundstrokePlayback = {
        stroke, deltaSeconds: 0, weight: 1, handedness, rootOffset: false,
      };
      const before = new Map(inspected.map((name) => {
        const bone = attached.pose.bones.get(name);
        return [name, {
          position: attached.pose.point(name),
          rotation: bone.getWorldQuaternion(new THREE.Quaternion()),
        }];
      }));
      attached.update();
      const changed = inspected.filter((name) => {
        const bone = attached.pose.bones.get(name);
        return attached.pose.point(name).distanceTo(before.get(name).position) > 0.005
          || bone.getWorldQuaternion(new THREE.Quaternion()).angleTo(before.get(name).rotation) > 0.005;
      });
      assert.ok(changed.includes('neck_01'), `${stroke}/${handedness}: recorded motion must reach the neck`);
      assert.ok(changed.some((name) => name.startsWith('upperarm_') || name.startsWith('lowerarm_')),
        `${stroke}/${handedness}: recorded motion must guide the arm chains`);
      assert.ok(changed.some((name) => name.startsWith('thigh_') || name.startsWith('calf_') || name.startsWith('foot_')),
        `${stroke}/${handedness}: recorded motion must move the lower body`);
      for (const [shoe, foot] of [[rig.leftShoe, 'foot_r'], [rig.rightShoe, 'foot_l']]) {
        const shoePosition = rig.root.worldToLocal(shoe.getWorldPosition(new THREE.Vector3()));
        assert.ok(shoePosition.distanceTo(attached.pose.point(foot)) < 0.1,
          `${stroke}/${handedness}: shoes must stay attached to animated feet`);
        assert.ok(shoe.quaternion.toArray().every(Number.isFinite));
      }
      for (const name of inspected) {
        assert.ok(attached.pose.bones.get(name).matrixWorld.elements.every(Number.isFinite));
      }
    }
  }
});

test('the same captured strokes and volleys retarget onto the female player rig', async () => {
  const template = await nativePlayerTemplate('female');
  const rig = sceneApi.makePlayer(0x275c77, 0x333333);
  const attached = humans.attachHumanPlayer(template, rig, 0x275c77);
  const handBones = ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r'];

  for (const stroke of ['forehand', 'backhand', 'serve', 'volley-forehand', 'volley-backhand']) {
    for (const handedness of ['right', 'left']) {
      rig.root.userData.dominantHandedness = handedness;
      rig.root.userData.groundstrokePlayback = {
        stroke, deltaSeconds: 0, weight: 1, handedness, rootOffset: false,
      };
      const before = handBones.map(name => attached.pose.bones.get(name).getWorldQuaternion(new THREE.Quaternion()));
      attached.update();
      assert.ok(handBones.some((name, index) =>
        attached.pose.bones.get(name).getWorldQuaternion(new THREE.Quaternion()).angleTo(before[index]) > 0.005),
      `${stroke}/${handedness}: captured motion must animate the female rig`);
    }
  }
});

test('captured recovery compresses quick take-backs, limits trunk lean, and drives a wide lunge', async () => {
  const template = await nativePlayerTemplate('male');
  const rig = sceneApi.makePlayer(0x275c77, 0x333333);
  // Omit the variant argument: this is the player used by live broadcasts.
  const attached = humans.attachHumanPlayer(template, rig, 0x275c77);

  const playback = {
    stroke: 'forehand', handedness: 'right', deltaSeconds: -0.2, weight: 1,
    rootOffset: false, hands: 'one',
  };
  rig.root.userData.groundstrokePlayback = { ...playback, leadScale: 1 };
  attached.update();
  const ordinaryTakeBack = attached.pose.bones.get('hand_r').quaternion.clone();
  rig.root.userData.groundstrokePlayback = { ...playback, leadScale: 1.7 };
  attached.update();
  const quickTakeBack = attached.pose.bones.get('hand_r').quaternion.clone();
  assert.ok(ordinaryTakeBack.angleTo(quickTakeBack) > 0.02,
    'a compressed lead should sample a later recorded preparation pose');

  rig.root.userData.groundstrokePlayback = { ...playback, deltaSeconds: 0, leadScale: undefined };
  attached.update();
  const trunk = attached.pose.point('neck_01').sub(attached.pose.point('pelvis'));
  const lean = trunk.angleTo(new THREE.Vector3(0, 1, 0));
  assert.ok(lean <= THREE.MathUtils.degToRad(24.5),
    `captured trunk lean ${THREE.MathUtils.radToDeg(lean)}°`);

  rig.root.userData.groundstrokePlayback = undefined;
  delete rig.root.userData.lunge;
  attached.update();
  const neutralLeadingKnee = attached.pose.point('calf_l').x;
  rig.root.userData.lunge = { weight: 1, side: 1 };
  attached.update();
  assert.ok(attached.pose.point('calf_l').x > neutralLeadingKnee + 0.05,
    'the leading knee should move out over the foot on the ball side');
});

test('the production native player selects the one-handed clip only for one-handed backhands', async () => {
  const template = await nativePlayerTemplate('male');
  const rig = sceneApi.makePlayer(0x275c77, 0x333333);
  const attached = humans.attachHumanPlayer(template, rig, 0x275c77);
  const sample = (stroke, hands) => {
    rig.root.userData.groundstrokePlayback = {
      stroke,
      deltaSeconds: 0.15,
      weight: 1,
      handedness: 'right',
      hands,
      rootOffset: false,
    };
    attached.update();
    return ['hand_l', 'hand_r'].map(name => attached.pose.point(name));
  };
  const oneHandedBackhand = sample('backhand', 'one');
  const twoHandedBackhand = sample('backhand', 'two');
  assert.ok(oneHandedBackhand[0].distanceTo(twoHandedBackhand[0]) > 0.05
    || oneHandedBackhand[1].distanceTo(twoHandedBackhand[1]) > 0.05,
  'the Claude production player must select the new backhand motion when requested');
});

test('the captured one-handed clip changes ground backhands, not forehands', async () => {
  const template = await nativePlayerTemplate('male');
  const rig = sceneApi.makePlayer(0x275c77, 0x333333);
  const attached = humans.attachHumanPlayer(template, rig, 0x275c77);
  const sources = Object.fromEntries(await Promise.all([
    'forehand', 'backhand', 'serve', 'smash', 'volley-forehand', 'volley-backhand',
  ].map(async stroke => {
    const filename = stroke === 'smash' ? 'tennis-smash-jarua.bvh' : `tennis-${stroke}.bvh`;
    return [stroke, await readFile(new URL(`../public/models/dmo-humans/${filename}`, import.meta.url), 'utf8')];
  })));
  sources.backhandOne = await readFile(
    new URL('../public/models/dmo-humans/tennis-backhand-one.bvh', import.meta.url),
    'utf8',
  );
  const capture = new capturedGroundstroke.DmoCapturedGroundstroke(
    attached.model, rig.root, attached.pose.rest, sources,
  );
  const sample = (stroke, oneHanded, handedness = 'right') => {
    attached.pose.reset();
    capture.apply({
      stroke,
      deltaSeconds: 0.15,
      weight: 1,
      handedness,
      rootOffset: false,
      oneHanded,
    });
    return ['hand_l', 'hand_r'].map(name => attached.pose.point(name));
  };
  for (const handedness of ['right', 'left']) {
    const oneHandedBackhand = sample('backhand', true, handedness);
    const twoHandedBackhand = sample('backhand', false, handedness);
    assert.ok(oneHandedBackhand[0].distanceTo(twoHandedBackhand[0]) > 0.05
      || oneHandedBackhand[1].distanceTo(twoHandedBackhand[1]) > 0.05,
    `${handedness}-handed player must use the one-handed backhand sample`);
  }
  const oneHandedForehand = sample('forehand', true);
  const twoHandedForehand = sample('forehand', false);
  assert.ok(oneHandedForehand[0].distanceTo(twoHandedForehand[0]) < 1e-6
    && oneHandedForehand[1].distanceTo(twoHandedForehand[1]) < 1e-6,
  'the one-handed backhand option must not alter forehand motion');
});

test('the Jarua smash is a one-handed overhead and mirrors to left-handed players', async () => {
  const template = await nativePlayerTemplate('male');
  const rig = sceneApi.makePlayer(0x275c77, 0x333333);
  const attached = humans.attachHumanPlayer(template, rig, 0x275c77);
  const read = (filename) => readFile(
    new URL(`../public/models/dmo-humans/${filename}`, import.meta.url), 'utf8',
  );
  const sources = {
    forehand: await read('tennis-forehand.bvh'),
    backhand: await read('tennis-backhand.bvh'),
    serve: await read('tennis-serve.bvh'),
    smash: await read('tennis-smash-jarua.bvh'),
    'volley-forehand': await read('tennis-volley-forehand.bvh'),
    'volley-backhand': await read('tennis-volley-backhand.bvh'),
  };
  const capture = new capturedGroundstroke.DmoCapturedGroundstroke(
    attached.model, rig.root, attached.pose.rest, sources,
  );
  assert.equal(capture.hasSmash, true);
  for (const [handedness, side] of [['right', 'r'], ['left', 'l']]) {
    attached.pose.reset();
    capture.apply({
      stroke: 'forehand',
      deltaSeconds: 0,
      weight: 1,
      handedness,
      rootOffset: false,
      smash: true,
    });
    assert.ok(attached.pose.point(`hand_${side}`).y > attached.pose.point('head').y,
      `${handedness}: racket hand should be above the head at smash contact`);
    attached.pose.reset();
    capture.apply({
      stroke: 'forehand',
      deltaSeconds: 0,
      weight: 1,
      handedness,
      rootOffset: false,
    });
    assert.ok(attached.pose.point(`hand_${side}`).y < attached.pose.point('head').y,
      `${handedness}: ordinary forehand contact should remain below the head`);
  }
});

test('missing optional clips retain normal stroke behavior and keep the player loading', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const filename = new URL(String(input), 'https://forum.test').pathname.split('/').pop();
    if (filename === 'tennis-backhand-one.bvh' || filename === 'tennis-smash-jarua.bvh') {
      return new Response('missing', { status: 404 });
    }
    const bytes = await readFile(new URL(`../public/models/dmo-humans/${filename}`, import.meta.url));
    return new Response(bytes);
  };
  try {
    const template = await humans.loadHumanModel('male', 'player', new AbortController().signal);
    const rig = sceneApi.makePlayer(0x275c77, 0x333333);
    const attached = humans.attachHumanPlayer(template, rig, 0x275c77);
    assert.equal(rig.root.userData.capturedSmash, false);
    rig.root.userData.groundstrokePlayback = {
      stroke: 'forehand',
      deltaSeconds: 0,
      weight: 1,
      handedness: 'right',
      smash: true,
      rootOffset: false,
    };
    assert.doesNotThrow(() => attached.update(), 'missing Jarua motion must leave the player usable');
    const smashFallback = ['hand_l', 'hand_r'].map(name => attached.pose.point(name).clone());
    rig.root.userData.groundstrokePlayback = {
      stroke: 'forehand',
      deltaSeconds: 0,
      weight: 1,
      handedness: 'right',
      rootOffset: false,
    };
    attached.update();
    for (const [index, name] of ['hand_l', 'hand_r'].entries()) {
      assert.ok(smashFallback[index].distanceTo(attached.pose.point(name)) < 1e-6,
        `missing smash asset falls back to the existing ${name} forehand pose`);
    }
    rig.root.userData.groundstrokePlayback = {
      stroke: 'backhand',
      deltaSeconds: 0,
      weight: 1,
      handedness: 'right',
      hands: 'one',
      rootOffset: false,
    };
    assert.doesNotThrow(() => attached.update());
  } finally {
    globalThis.fetch = originalFetch;
  }
});

for (const gender of ['male', 'female']) {
  test(`${gender} model is a bounded, textured CC0 skeletal asset`, async () => {
    const model = await asset(gender);
    const box = new THREE.Box3().setFromObject(model);
    assert.ok(box.max.y > 1.5 && box.max.y < 1.9);
    let mesh;
    model.traverse((object) => { if (object instanceof THREE.SkinnedMesh) mesh = object; });
    assert.ok(mesh);
    assert.ok(mesh.geometry.index.count / 3 <= 14000);
    const weights = mesh.geometry.getAttribute('skinWeight');
    for (let i = 0; i < weights.count; i += 37) {
      assert.ok(Math.abs(weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i) - 1) < 0.001);
    }
    const manifest = JSON.parse(await readFile(new URL('../public/models/dmo-humans/provenance.json', import.meta.url)));
    assert.equal(manifest.find((entry) => entry.filename === `${gender}-player.glb`).license, 'CC0-1.0');
  });

  test(`${gender} skeleton follows DMO joints after court rotation and translation`, async () => {
    const rig = sceneApi.makePlayer(0xffffff, 0x000000, gender === 'female');
    rig.root.position.set(-11.8, 0, 2.1);
    rig.root.rotation.y = Math.PI / 2;
    const template = await asset(gender);
    let sourceHandMesh;
    template.traverse((object) => {
      if (object instanceof THREE.SkinnedMesh) sourceHandMesh = object.geometry.getAttribute('position').array.slice();
    });
    const attached = humans.attachHumanPlayer(template, rig, 0x5979a0);
    attached.model.traverse((object) => {
      if (!(object instanceof THREE.SkinnedMesh)) return;
      assert.deepEqual(object.geometry.getAttribute('position').array, sourceHandMesh,
        'unarticulated fingers must retain their original surface');
    });
    for (const handY of [0.9, 1.45, 2.1, 0.6]) {
      sceneApi.poseLimb(rig.leftArm, new THREE.Vector3(0.21, 1.4, 0), new THREE.Vector3(0.31, 1.15, 0.1));
      sceneApi.poseLimb(rig.leftForearm, new THREE.Vector3(0.31, 1.15, 0.1), new THREE.Vector3(0.4, 1.0, 0.25));
      sceneApi.poseLimb(rig.rightArm, new THREE.Vector3(-0.21, 1.4, 0), new THREE.Vector3(-0.32, 1.25, 0.15));
      sceneApi.poseLimb(rig.rightForearm, new THREE.Vector3(-0.32, 1.25, 0.15), new THREE.Vector3(-0.4, handY, 0.3));
      for (const [side, sign] of [['left', -1], ['right', 1]]) {
        sceneApi.poseLimb(rig[`${side}Leg`], new THREE.Vector3(sign * 0.13, 0.9, 0), new THREE.Vector3(sign * 0.2, 0.45, 0.08));
        sceneApi.poseLimb(rig[`${side}Calf`], new THREE.Vector3(sign * 0.2, 0.45, 0.08), new THREE.Vector3(sign * 0.25, 0.1, 0.02));
      }
      rig.racket.position.set(-0.4, handY, 0.3);
      attached.update();
      const hand = attached.model.getObjectByName('RightHand');
      close(rig.root.worldToLocal(hand.getWorldPosition(new THREE.Vector3())), new THREE.Vector3(-0.4, handY, 0.3));
      attached.model.traverse((object) => {
        if (object instanceof THREE.Bone) assert.ok(object.matrixWorld.elements.every(Number.isFinite));
      });
    }
    rig.root.userData.dominantHandedness = 'left';
    attached.update();
    const leftHand = attached.model.getObjectByName('LeftHand');
    assert.ok(leftHand.matrixWorld.elements.every(Number.isFinite));
    assert.equal(rig.body.visible, false);
    assert.equal(rig.racket.visible, true);
    assert.equal(rig.leftShoe.visible, true);
    assert.ok(rig.leftShoe.getObjectByName('tennis-sock'));
    attached.model.traverse((object) => {
      if (!(object instanceof THREE.SkinnedMesh)) return;
      const indices = object.geometry.index, positions = object.geometry.getAttribute('position');
      for (let i = 0; i < indices.count; i += 3) {
        assert.ok(Math.max(...[0, 1, 2].map((j) => positions.getY(indices.getX(i + j)))) >= 0.115);
      }
    });
    assert.equal(attached.model.visible, true);
    humans.disposeHumanModel(attached.model);
  });
}

test('tennis handle crosses the palm while the ready palm faces down', () => {
  const racket = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, -0.25, 0.3));
  const shaft = new THREE.Vector3(0, 1, 0).applyQuaternion(racket);
  const right = racketPose.racketHandFrame(racket, false);
  const left = racketPose.racketHandFrame(racket, true);
  close(racketPose.HAND_GRIP_SHAFT.clone().applyQuaternion(right), shaft);
  const mirroredShaft = racketPose.HAND_GRIP_SHAFT.clone(); mirroredShaft.x *= -1;
  close(mirroredShaft.applyQuaternion(left), shaft);
  const rightPalm = new THREE.Vector3(0, 0, -1).applyQuaternion(right);
  const leftPalm = new THREE.Vector3(0, 0, -1).applyQuaternion(left);
  const racketFace = new THREE.Vector3(0, 0, 1).applyQuaternion(racket);
  assert.ok(rightPalm.dot(racketFace) > 0.999);
  assert.ok(leftPalm.dot(racketFace) > 0.999);
  const fingerDirection = new THREE.Vector3(0, 1, 0).applyQuaternion(right);
  assert.ok(Math.abs(fingerDirection.dot(shaft)) < 0.4, 'fingers must wrap across, not run along, the shaft');
  const ready = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.42, 0, 0));
  for (const left of [false, true]) {
    const palm = new THREE.Vector3(0, 0, -1).applyQuaternion(racketPose.racketHandFrame(ready, left));
    assert.ok(palm.y < -0.4, 'the ready palm must cover the handle from above');
  }
});

test('ready grip bends the arm instead of forcing a right-angle wrist', () => {
  for (const left of [false, true]) {
    const side = left ? 1 : -1;
    const shoulder = new THREE.Vector3(side * 0.39 * 0.59, 1.44, 0);
    const grip = new THREE.Vector3(side * 0.39, 1.12, 0.06);
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.42, 0, -side * 0.12));
    const wrist = racketPose.racketGripWrist(grip, rotation, left);
    const elbow = racketPose.racketGripElbow(shoulder, wrist, rotation, left);
    assert.ok(Math.abs(elbow.distanceTo(shoulder) - 0.31) < 1e-6);
    assert.ok(Math.abs(elbow.distanceTo(wrist) - 0.29) < 1e-6);
    const forearm = wrist.clone().sub(elbow).normalize();
    const handDirection = new THREE.Vector3(0, 1, 0).applyQuaternion(racketPose.racketHandFrame(rotation, left));
    assert.ok(forearm.dot(handDirection) > 0.85, 'the hand must continue the forearm without a sharp wrist bend');
  }
});

test('finger-jointed hands wrap the actual shaft and oppose it with the thumb', async () => {
    const template = await articulatedHandAsset();
    const center = racketPose.HAND_GRIP_CENTER.clone();
    const shaft = racketPose.HAND_GRIP_SHAFT.clone();
    const radius = 0.019;
    const point = (hand, name) => hand.joints.get(name).bone.position.clone()
      .sub(hand.joints.get('wrist').bone.position).applyQuaternion(handCanonical);
    const radialDistance = value => {
      const offset = value.clone().sub(center);
      return offset.addScaledVector(shaft, -offset.dot(shaft)).length();
    };
    for (const left of [false, true]) {
      const hand = articulated.makeArticulatedHand(template, left);
      assert.equal(hand.joints.size, 25);
      const tip = hand.joints.get('middle-finger-tip'), before = tip.bone.position.clone();
      let vertices;
      hand.model.traverse(o => { if (o instanceof THREE.SkinnedMesh) vertices = o.geometry.getAttribute('position').array.slice(); });
      hand.setGrip(true, { center, shaft, radius });
      assert.ok(tip.bone.position.distanceTo(before) > 0.015,
        'the grip pose must flex the finger chain around the handle');
      hand.joints.forEach(j => assert.ok([...j.bone.position.toArray(), ...j.bone.quaternion.toArray()].every(Number.isFinite)));
      hand.model.traverse(o => { if (o instanceof THREE.SkinnedMesh) assert.deepEqual(o.geometry.getAttribute('position').array, vertices); });
      let nearHandleSamples = 0;
      for (const prefix of ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) {
        const names = ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip']
          .map(part => `${prefix}-${part}`);
        for (let segment = 0; segment < 3; segment++) {
          const from = point(hand, names[segment]);
          const to = point(hand, names[segment + 1]);
          for (const fraction of [0.25, 0.5, 0.75, 1]) {
            const distance = radialDistance(from.clone().lerp(to, fraction));
            assert.ok(distance >= radius - 0.001, `${prefix} must not penetrate the handle`);
            if (distance <= radius + 0.018) nearHandleSamples++;
          }
        }
      }
      assert.ok(nearHandleSamples >= 8, 'multiple finger segments must follow the handle surface');
      const thumbDistance = radialDistance(point(hand, 'thumb-tip'));
      assert.ok(Math.abs(thumbDistance - (radius + 0.006)) < 0.014,
        `thumb must oppose the fingers on the handle (${thumbDistance.toFixed(3)} m)`);
      const closedTip = tip.bone.position.clone();
      hand.setGrip(false);
      close(tip.bone.position, before);
      hand.setGrip(true, { center, shaft, radius });
      close(tip.bone.position, closedTip);
      hand.setGrip(false);
      close(tip.bone.position, before);
    }
});

test('attached dominant hand tracks the transformed racket grip', async () => {
  const rig = sceneApi.makePlayer(0xffffff, 0x000000, false);
  rig.root.position.set(-11.8, 0, 2.1);
  rig.root.rotation.y = Math.PI / 2;
  rig.root.userData.dominantHandedness = 'right';
  rig.root.userData.twoHandedGrip = false;
  rig.racket.position.set(0.39, 1.1, 0.04);
  rig.racket.quaternion.setFromEuler(new THREE.Euler(0.35, -0.2, 0.4));

  const body = new THREE.Group();
  const leftWrist = new THREE.Bone();
  leftWrist.name = 'LeftHand';
  body.add(leftWrist);
  const rightWrist = new THREE.Bone();
  rightWrist.name = 'RightHand';
  rightWrist.position.copy(racketPose.racketGripWrist(
    rig.racket.position, rig.racket.quaternion, false,
  ));
  rightWrist.quaternion.copy(racketPose.racketHandFrame(rig.racket.quaternion, false));
  body.add(rightWrist);
  rig.root.add(body);

  const updateHands = articulated.attachArticulatedHands(
    await articulatedHandAsset(), rig, body,
  );
  updateHands();
  rig.root.updateMatrixWorld(true);

  const hand = rig.root.getObjectByName('articulated-right-hand');
  assert.ok(hand, 'dominant articulated hand should be attached');
  const gripWorld = rig.racket.getWorldPosition(new THREE.Vector3());
  const localGrip = hand.worldToLocal(gripWorld.clone());
  close(localGrip, racketPose.HAND_GRIP_CENTER);
  const racketRotation = rig.racket.getWorldQuaternion(new THREE.Quaternion());
  const shaft = new THREE.Vector3(0, 1, 0).applyQuaternion(racketRotation).normalize();
  const shaftEnd = hand.worldToLocal(gripWorld.clone().add(shaft));
  const localShaft = shaftEnd.sub(localGrip).normalize();
  close(localShaft, racketPose.HAND_GRIP_SHAFT);

  const center = gripWorld;
  const radialDistance = point => {
    const offset = point.clone().sub(center);
    return offset.addScaledVector(shaft, -offset.dot(shaft)).length();
  };
  const contacts = [];
  for (const prefix of ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']) {
    for (const part of ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip']) {
      const joint = hand.getObjectByName(`${prefix}-${part}`);
      assert.ok(joint, `missing ${prefix}-${part}`);
      contacts.push(radialDistance(joint.getWorldPosition(new THREE.Vector3())));
    }
  }
  assert.ok(Math.min(...contacts) >= 0.018, 'attached fingers must not pass through the racket handle');
  assert.ok(Math.min(...contacts) <= 0.04, 'attached fingers must remain close enough to grip the handle');
  const thumb = hand.getObjectByName('thumb-tip');
  assert.ok(Math.abs(radialDistance(thumb.getWorldPosition(new THREE.Vector3())) - 0.025) < 0.014);
});

test('racket face follows ball flight while retaining the contact shaft axis', () => {
  for (const sign of [-1, 1]) {
    const shaft = new THREE.Vector3(sign * 0.9, 0.35, 0).normalize();
    const flight = new THREE.Vector3(0, 0.08, 1).normalize();
    const rotation = racketPose.racketContactOrientation(shaft, flight);
    close(new THREE.Vector3(0, 1, 0).applyQuaternion(rotation), shaft);
    const expectedNormal = flight.clone().addScaledVector(shaft, -flight.dot(shaft)).normalize();
    close(new THREE.Vector3(0, 0, 1).applyQuaternion(rotation), expectedNormal);
  }
  for (const flight of [new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]) {
    const rotation = racketPose.racketContactOrientation(new THREE.Vector3(0, 1, 0), flight);
    assert.ok(rotation.toArray().every(Number.isFinite));
  }
});

test('crowd uses seated textured instancing and retains gaze/applause updates', async () => {
  const scene = new THREE.Scene();
  const oldCrowd = sceneApi.buildCrowd(scene);
  const batches = crowds.attachHumanCrowd(scene, oldCrowd, [await asset('male', 'crowd'), await asset('female', 'crowd')]);
  const occupiedSeats = oldCrowd.seats.filter((seat) => seat.occupied);
  assert.equal(batches.length, 96, 'eight appearance variants cover both body models and six poses');
  assert.ok(occupiedSeats.length < oldCrowd.seats.length, 'some seats remain empty');
  assert.ok(batches.every((mesh) => mesh.instanceMatrix.count <= Math.max(
    16, Math.ceil(oldCrowd.seats.length / 4),
  )), 'appearance batches avoid allocating full-capacity crowd buffers each');
  assert.equal(batches.reduce((sum, mesh) => sum + mesh.count, 0), occupiedSeats.length);
  const shoes = scene.getObjectByName('wtsl-detailed-crowd-shoes');
  assert.ok(shoes?.isInstancedMesh);
  assert.equal(shoes.count, occupiedSeats.length * 2);
  const leftColor = new THREE.Color(), rightColor = new THREE.Color();
  shoes.getColorAt(0, leftColor);
  shoes.getColorAt(1, rightColor);
  assert.ok(leftColor.equals(rightColor), 'each spectator wears a matched pair of shoes');
  assert.ok(batches.every(mesh => Array.isArray(mesh.material) && mesh.geometry.groups.length === 4
    && mesh.geometry.groups.map(group => group.materialIndex).join(',') === '0,1,2,3'),
    'skin, torso, trousers and replacement hands retain separate materials through the bake');
  for (const mesh of batches) {
    const covered = mesh.geometry.groups.reduce((sum, group) => sum + group.count, 0);
    assert.equal(covered, mesh.geometry.index.count, 'every baked body/hand triangle has a material');
  }
  assert.equal(scene.getObjectByName('wtsl-spectator-heads').visible, false);
  oldCrowd.update(2, true, new THREE.Vector3(11, 0.5, 5));
  assert.ok(batches.some((mesh, index) => index % 6 >= 3 && mesh.count > 0));
  assert.equal(batches.reduce((sum, mesh) => sum + mesh.count, 0), occupiedSeats.length);
  for (const mesh of batches) {
    assert.ok(mesh.geometry.boundingBox.max.y > 1.2);
    assert.ok(mesh.geometry.boundingBox.max.y < 1.7);
    assert.equal(mesh.castShadow, false);
  }
  const caps = scene.getObjectByName('wtsl-crowd-caps');
  assert.ok(caps, 'some spectators wear caps');
  assert.equal(caps.count,
    oldCrowd.seats.filter((seat) => seat.occupied && seat.sourceIndex % 17 === 7).length,
    'empty seats do not receive floating caps');
  oldCrowd.setDensity(0);
  oldCrowd.update(2.2, false);
  assert.equal(shoes.count, 0, 'detailed footwear follows an empty crowd');
  oldCrowd.setDensity(1);
  oldCrowd.update(2.4, false);
  assert.equal(shoes.count, oldCrowd.seats.length * 2, 'every detailed spectator keeps both shoes');
});

test('coaches occupy reserved lower-stand seats and the seated umpire tracks the ball', async () => {
  const scene = new THREE.Scene();
  const fixtures = sceneApi.buildCourtFixtures(scene);
  const crowd = sceneApi.buildCrowd(scene);
  const male = await asset('male', 'crowd');
  const female = await asset('female', 'crowd');
  crowds.attachHumanCourtStaff(scene, fixtures, [male, female], crowd);
  assert.ok(scene.getObjectByName('wtsl-court-coach-1'));
  assert.ok(scene.getObjectByName('wtsl-court-coach-2'));
  for (const index of [1, 2]) {
    const space = scene.getObjectByName(`wtsl-coach-space-${index}`);
    assert.equal(space.userData.offCourt, true);
    assert.equal(space.userData.seatRow, 1);
    assert.ok(Math.abs(space.position.z) > 13);
  }
  assert.equal(scene.getObjectByName('wtsl-player-bench-left').getObjectByName('wtsl-court-coach-1'), undefined);
  assert.equal(scene.getObjectByName('wtsl-player-bench-right').getObjectByName('wtsl-court-coach-2'), undefined);
  assert.equal(scene.getObjectByName('wtsl-umpire-placeholder').visible, false);
  const umpire = scene.getObjectByName('wtsl-detailed-umpire');
  assert.equal(umpire.userData.role, 'chair-umpire');
  assert.equal(scene.getObjectByName('wtsl-umpire-badge').userData.role, 'chair-umpire-identification');
  const posedBones = new Map();
  umpire.traverse((object) => {
    if (object.isBone) posedBones.set(object.name, object);
  });
  const foot = posedBones.get('LeftFoot').getWorldPosition(new THREE.Vector3());
  const knee = posedBones.get('LeftLeg').getWorldPosition(new THREE.Vector3());
  const hip = posedBones.get('Hips').getWorldPosition(new THREE.Vector3());
  assert.ok(foot.y >= 1.0 && foot.y <= 1.04, `umpire foot should rest near the raised chair footrest, got ${foot.y}`);
  assert.ok(
    knee.y > foot.y + 0.25 && knee.y < foot.y + 0.30 && knee.y < hip.y - 0.04,
    `umpire legs should stay tucked between the seated hip and raised footrest (foot=${foot.y}, knee=${knee.y}, hip=${hip.y})`,
  );
  const head = umpire.getObjectByName('Head');
  const before = head.quaternion.clone();
  fixtures.update(new THREE.Vector3(7, 2, -10));
  assert.ok(head.quaternion.angleTo(before) > 0.01);
});

test('near-crowd faces reuse the native player head and follow seated gaze', async () => {
  const nativeTemplate = await nativePlayerTemplate('male');
  const faceSet = nativeFaceApi.createNativeFaceSet(nativeTemplate);
  const highDetailMale = await asset('male', 'player');
  const highDetailFemale = await asset('female', 'player');
  const scene = new THREE.Scene();
  const crowd = sceneApi.buildCrowd(scene);
  const fixtures = sceneApi.buildCourtFixtures(scene);
  crowds.attachHumanCrowd(
    scene,
    crowd,
    [await asset('male', 'crowd'), await asset('female', 'crowd')],
    faceSet,
  );
  crowd.setHighDetailModel(highDetailMale, 0);
  crowd.update(0.2, false);

  const skinMeshes = scene.children.filter((object) => object.name.startsWith('wtsl-native-face-'));
  const hairMeshes = scene.children.filter((object) => object.name.startsWith('wtsl-native-hair-'));
  const selectedNearSeats = crowd.seats.filter((seat) =>
    seat.occupied && seat.row < 2 && (seat.sourceIndex % 2) === 0).length;
  assert.ok(faceSet.male[0].skin.index.count / 3 > 4_000);
  assert.ok(faceSet.male[0].hair.getAttribute('position').count > 100);
  assert.equal(skinMeshes.reduce((sum, mesh) => sum + mesh.count, 0), selectedNearSeats);
  assert.equal(hairMeshes.reduce((sum, mesh) => sum + mesh.count, 0), selectedNearSeats);

  const highBody = scene.children.find((object) =>
    object.name.startsWith('wtsl-high-detail-0-0-spectators-'));
  let sourceBody;
  highDetailMale.traverse((object) => {
    if (!sourceBody && object.isSkinnedMesh) sourceBody = object;
  });
  assert.ok(highBody?.isInstancedMesh);
  assert.ok(highBody.geometry.index.count < sourceBody.geometry.index.count,
    'the old crowd face is removed before the exact player face is instanced');
  crowds.attachHumanCourtStaff(
    scene,
    fixtures,
    [highDetailMale, highDetailFemale],
    crowd,
    highDetailMale,
    faceSet,
  );
  assert.ok(scene.getObjectByName('wtsl-detailed-umpire').getObjectByName('wtsl-native-player-face'));
  assert.ok(scene.getObjectByName('wtsl-court-coach-1').getObjectByName('wtsl-native-player-face'));
  nativeFaceApi.disposeNativeFaceSet(faceSet);
});

test('native player model supports the same landmark pose used for a detailed umpire', async () => {
  const template = await asset('male', 'player');
  const space = new THREE.Group();
  space.add(template);
  assert.doesNotThrow(() => new humans.HumanPose(template, space));
});

test('limb roll is spread along helper twist bones without changing hand or forearm orientation', async () => {
  const template = await nativePlayerTemplate('male');
  const rig = sceneApi.makePlayer(0x275c77, 0x333333);
  const attached = humans.attachHumanPlayer(template, rig, 0x275c77);
  const { pose } = attached;
  const twist = await loadTs('../components/DmoNativeTwist.ts');
  attached.update();
  const roll = new THREE.Quaternion().setFromAxisAngle(
    pose.bones.get('hand_r').position.clone().normalize(), 1.4);
  pose.bones.get('lowerarm_r').quaternion.multiply(roll);
  pose.model.updateMatrixWorld(true);
  const before = ['lowerarm_r', 'hand_r', 'calf_r'].map(n => pose.bones.get(n).getWorldQuaternion(new THREE.Quaternion()));
  const positions = ['lowerarm_r', 'hand_r', 'middle_01_r'].map(n => pose.point(n));
  twist.distributeNativeTwist(pose.bones, pose.rest);
  pose.model.updateMatrixWorld(true);
['hand_r', 'calf_r'].forEach((n, i) => assert.ok(
    pose.bones.get(n).getWorldQuaternion(new THREE.Quaternion()).angleTo(before[i + 1]) < 1e-3, `${n} orientation changed`));
  ['lowerarm_r', 'hand_r', 'middle_01_r'].forEach((n, i) => assert.ok(pose.point(n).distanceTo(positions[i]) < 1e-6, `${n} moved`));
  // The forearm bone becomes a pure hinge; its helper now carries the roll.
  const helper = pose.bones.get('lowerarm_twist_r');
  assert.ok(2 * Math.acos(Math.min(1, Math.abs(helper.quaternion.w))) > 0.8, 'forearm roll was not moved to its helper');
  const lowerNow = pose.bones.get('lowerarm_r').getWorldQuaternion(new THREE.Quaternion());
  assert.ok(lowerNow.angleTo(before[0]) > 0.8, 'forearm bone still carries the roll');
});

test('kits mix collared, V-neck and racerback cuts with invented sportswear sponsors', () => {
  const atp = nativeKit.ATP_PLAYER_KITS, wta = nativeKit.WTA_PLAYER_KITS;
  const polos = atp.filter(kit => kit.maleNeck === 'polo');
  assert.ok(polos.length >= 4, 'several ATP kits are collared polos');
  assert.ok(polos.every(kit => kit.maleTopStyle !== 'sleeveless'), 'a collar always comes with sleeves');
  assert.ok(atp.some(kit => kit.maleNeck === 'v-neck'));
  assert.ok(atp.some(kit => kit.maleTopStyle === 'sleeveless'), 'sleeveless men\'s tops stay in the mix');
  const tanks = wta.filter(kit => kit.femaleTopStyle === 'sleeveless');
  assert.ok(tanks.length >= 5, 'plenty of WTA tank tops');
  assert.ok(tanks.filter(kit => kit.femaleBack === 'racerback').length >= 3, 'some tanks are racerbacks');
  assert.ok(wta.every(kit => kit.femaleBack !== 'racerback' || kit.femaleTopStyle === 'sleeveless'));
  const names = [...nativeKit.KIT_SPORTSWEAR_BRANDS.map(brand => brand.name), ...nativeKit.KIT_PARTNER_BRANDS];
  assert.equal(new Set(names).size, names.length, 'every invented brand name is distinct');
  assert.ok(names.every(name => !/WTSL/.test(name)));
  for (const kit of [...atp, ...wta]) {
    assert.ok(nativeKit.KIT_SPORTSWEAR_BRANDS[kit.brand], `${kit.id} has a maker`);
    assert.ok(nativeKit.KIT_PARTNER_BRANDS[kit.partner], `${kit.id} has a sleeve partner`);
  }
});

test('every hairstyle, beard and headband is fitted to the head itself', async () => {
  const seen = new Set();
  for (const [female, kits] of [[false, nativeKit.ATP_PLAYER_KITS], [true, nativeKit.WTA_PLAYER_KITS]]) {
    for (const kit of kits) {
      const style = female ? kit.femaleHairStyle : kit.maleHairStyle;
      const key = `${female}:${style}:${female ? '' : kit.facialHair}:${kit.headwear}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const model = await nativePlayerTemplate(female ? 'female' : 'male');
      nativeKit.dressNativePlayer(model, kit.shirtColor, female, kit, 0);
      model.updateMatrixWorld(true);
      const head = model.getObjectByName('head').getWorldPosition(new THREE.Vector3());
      const skull = head.clone().add(new THREE.Vector3(0, 0.055, 0.006));
      const label = `${kit.id} (${style})`;

      const hair = model.getObjectByName('native-cropped-hair');
      assert.equal(hair.userData.hairStyle, style, label);
      hair.geometry.computeBoundingBox();
      const top = hair.geometry.boundingBox.max.y - head.y;
      assert.ok(top > 0.14 && top < 0.2, `${label}: hair top sits on the scalp (${top.toFixed(3)})`);

      if (!female && kit.facialHair === 'stubble') {
        let body;
        model.traverse(o => { if (!body && o.isSkinnedMesh) body = o; });
        assert.equal(body.userData.facialHair, 'stubble', `${label}: stubble is painted on the skin`);
        assert.equal(model.getObjectByName('native-player-facial-hair-1'), undefined);
      } else if (!female && kit.facialHair !== 'none') {
        const beard = model.getObjectByName('native-player-facial-hair-1');
        assert.equal(beard?.userData.facialHair, kit.facialHair, label);
        beard.geometry.computeBoundingBox();
        const box = beard.geometry.boundingBox;
        assert.ok(box.max.y - head.y < 0.045 && box.min.y - head.y > -0.13, `${label}: facial hair stays on the lower face`);
        assert.ok(box.max.z - head.z > 0.09, `${label}: facial hair reaches the front of the face`);
      }
      if (kit.headwear !== 'none') {
        const band = new THREE.Box3().setFromObject(model.getObjectByName('native-player-headband-1'));
        const middle = band.getCenter(new THREE.Vector3()).sub(head);
        assert.ok(middle.y > 0.06 && middle.y < 0.1, `${label}: headband at the forehead (${middle.y.toFixed(3)})`);
        assert.ok(band.max.z - head.z > 0.095 && band.min.z - head.z < -0.08, `${label}: headband goes round the head`);
        assert.ok(band.max.x - head.x < 0.13, `${label}: headband hugs the head`);
      }
      const tie = model.getObjectByName('native-player-hair-tie-1');
      if (tie) {
        const reach = tie.getWorldPosition(new THREE.Vector3()).distanceTo(skull);
        assert.ok(reach > 0.07 && reach < 0.125, `${label}: hair tie sits on the back of the head (${reach.toFixed(3)})`);
      }
      const curtain = model.getObjectByName('native-player-hair-curtain-1');
      assert.equal(Boolean(curtain), ['flow', 'bob', 'curly'].includes(style), `${label}: long hair hangs as a curtain`);
      if (curtain) {
        const drop = new THREE.Box3().setFromObject(curtain);
        assert.ok(drop.min.y - head.y < -0.04, `${label}: the curtain falls below the ears`);
        assert.ok(drop.max.z - head.z < 0.06, `${label}: the curtain stays off the face`);
      }
      if (female) {
        const earring = model.getObjectByName('native-wta-earring-right-1').getWorldPosition(new THREE.Vector3()).sub(head);
        assert.ok(Math.abs(earring.x) > 0.064 && Math.abs(earring.x) < 0.09 && earring.y > -0.03 && earring.y < 0.005,
          `${label}: earring on the ear lobe`);
      }
    }
  }
  assert.ok(seen.size >= 20);
});

test('players get their own face: eyeballs in the sockets, brows, and a sculpt from their name', async () => {
  const same = nativeKit.faceShapeFor('Player One', false);
  assert.deepEqual(nativeKit.faceShapeFor('Player One', false), same, 'the same player always gets the same face');
  assert.notDeepEqual(nativeKit.faceShapeFor('Player Two', false), same);
  const colours = new Set(Array.from({ length: 300 }, (_, i) => nativeKit.faceShapeFor(`p${i}`, false).eyeColorName));
  assert.ok(colours.size >= 5, 'eye colours vary');

  const headVertex = async (female, faceSeed) => {
    const model = await nativePlayerTemplate(female ? 'female' : 'male');
    const kit = { ...nativeKit.BROADCAST_PLAYER_KITS[0], faceSeed };
    nativeKit.dressNativePlayer(model, kit.shirtColor, female, kit, 0);
    model.updateMatrixWorld(true);
    return model;
  };
  for (const female of [false, true]) {
    const model = await headVertex(female, 'Player One');
    const head = model.getObjectByName('head').getWorldPosition(new THREE.Vector3());
    for (const side of ['left', 'right']) {
      const eye = model.getObjectByName(`native-player-eye-${side}-1`);
      assert.ok(eye, `${side} eye`);
      const at = eye.getWorldPosition(new THREE.Vector3()).sub(head);
      assert.ok(Math.abs(Math.abs(at.x) - 0.03) < 0.01 && Math.abs(at.y - 0.039) < 0.01 && Math.abs(at.z - 0.08) < 0.01,
        `${side} eye sits in its socket (${at.toArray().map(v => v.toFixed(3))})`);
      assert.ok(model.getObjectByName(`native-player-eye-${side}-1-iris`));
      assert.ok(model.getObjectByName(`native-player-eye-${side}-1-pupil`));
    }
    const left = model.getObjectByName('native-player-eye-left-1').getWorldPosition(new THREE.Vector3());
    const right = model.getObjectByName('native-player-eye-right-1').getWorldPosition(new THREE.Vector3());
    assert.ok(left.x > right.x, 'the left eye is on the player\'s left (+X)');
    const brows = model.getObjectByName('native-player-brows-1');
    brows.geometry.computeBoundingBox();
    const browY = brows.geometry.boundingBox.getCenter(new THREE.Vector3()).y - head.y;
    assert.ok(browY > 0.05 && browY < 0.075, `brows above the eyes (${browY.toFixed(3)})`);
    let body;
    model.traverse(o => { if (!body && o.isSkinnedMesh) body = o; });
    const tints = body.geometry.getAttribute('color');
    assert.ok(tints, 'the face is painted (lips, cheeks, eye shade)');
    let reddest = 0;
    for (let i = 0; i < tints.count; i++) reddest = Math.max(reddest, tints.getX(i) - tints.getY(i));
    assert.ok(reddest > 0.1, 'lips are tinted');
    assert.equal(Boolean(model.getObjectByName('native-wta-lash-line-left-1')), female);

    // Eyes turn toward a target (e.g. the ball), and back ahead without one.
    const toTheirLeft = head.clone().add(new THREE.Vector3(1.5, 0, 2));
    nativeKit.aimNativePlayerEyes(model, toTheirLeft, 1);
    const eye = model.getObjectByName('native-player-eye-left-1');
    assert.ok(eye.rotation.y > 0.2 && eye.rotation.y <= 0.45, `eyes turn toward the target (${eye.rotation.y.toFixed(2)})`);
    nativeKit.aimNativePlayerEyes(model, head.clone().add(new THREE.Vector3(0, 0, -3)), 1);
    assert.equal(eye.rotation.y, 0, 'a target behind the head: eyes rest ahead');
  }

  // Two players' heads differ; their eyes still fit.
  const a = await headVertex(false, 'Player One');
  const b = await headVertex(false, 'Player Two');
  const bodyOf = model => { let body; model.traverse(o => { if (!body && o.isSkinnedMesh) body = o; }); return body; };
  const pa = bodyOf(a).geometry.getAttribute('position'), pb = bodyOf(b).geometry.getAttribute('position');
  let biggest = 0;
  for (let i = 0; i < pa.count; i++) {
    biggest = Math.max(biggest, Math.hypot(pa.getX(i) - pb.getX(i), pa.getY(i) - pb.getY(i), pa.getZ(i) - pb.getZ(i)));
  }
  assert.ok(biggest > 0.002 && biggest < 0.03, `faces are sculpted differently, within reason (${biggest.toFixed(4)})`);
});

const playerHeadsApi = await loadTs('../components/DmoPlayerHeads.ts');
async function playerHeadAssets() {
  const dir = '../public/models/dmo-humans/player-heads/';
  const manifest = JSON.parse(await readFile(new URL(`${dir}player-heads.json`, import.meta.url), 'utf8'));
  const bytes = await readFile(new URL(`${dir}player-heads.bin`, import.meta.url));
  const data = playerHeadsApi.parsePlayerHeadData(manifest, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const headFor = (key) => {
    const entry = manifest.heads.find(head => head.key === key);
    return {
      key, vertexCount: data.vertexCount, indices: data.indices, uv: data.uv, displacement: data.moves.get(key),
      texture: new THREE.Texture(), skin: parseInt(entry.skin.slice(1), 16), iris: parseInt(entry.iris.slice(1), 16),
    };
  };
  return { manifest, data, headFor };
}

test('real faces: each player keeps one head, chosen by gender and skin tone', async () => {
  const { manifest } = await playerHeadAssets();
  const women = manifest.heads.filter(head => head.gender === 'female');
  const men = manifest.heads.filter(head => head.gender === 'male');
  assert.ok(women.length >= 5 && men.length >= 5, 'several heads for each tour');
  const once = playerHeadsApi.choosePlayerHeads(manifest.heads, 'female', ['Player One', 'Player Two'], [null, null]);
  assert.deepEqual(playerHeadsApi.choosePlayerHeads(manifest.heads, 'female', ['Player One', 'Player Two'], [null, null]), once,
    'the same players get the same heads every time');
  assert.ok(once.every(key => women.some(head => head.key === key)), 'WTA players get women\'s heads');
  assert.notEqual(once[0], once[1], 'two players in a match get different faces');
  // With a known complexion, the head is one of the closest in skin tone.
  const lightness = key => { const c = new THREE.Color(parseInt(manifest.heads.find(h => h.key === key).skin.slice(1), 16)); return c.r + c.g + c.b; };
  const darkest = [...men].sort((a, b) => lightness(a.key) - lightness(b.key))[0];
  const [pick] = playerHeadsApi.choosePlayerHeads(manifest.heads, 'male', ['Someone'], [parseInt(darkest.skin.slice(1), 16)]);
  const ranked = men.map(h => h.key).sort((a, b) => Math.abs(lightness(a) - lightness(darkest.key)) - Math.abs(lightness(b) - lightness(darkest.key)));
  assert.ok(ranked.slice(0, 4).includes(pick), 'a dark complexion gets one of the darker faces');
});

test('a transplanted head reshapes the face, takes the face texture, and keeps the eyes in their sockets', async () => {
  const { manifest, headFor } = await playerHeadAssets();
  for (const female of [false, true]) {
    const entry = manifest.heads.find(head => head.gender === (female ? 'female' : 'male'));
    const plain = await nativePlayerTemplate(female ? 'female' : 'male');
    const model = await nativePlayerTemplate(female ? 'female' : 'male');
    const kit = { ...nativeKit.BROADCAST_PLAYER_KITS[0], head: headFor(entry.key), skinColor: null };
    nativeKit.dressNativePlayer(model, kit.shirtColor, female, kit, 0);
    nativeKit.dressNativePlayer(plain, kit.shirtColor, female, { ...kit, head: null }, 0);
    model.updateMatrixWorld(true);
    let body;
    model.traverse(o => { if (!body && o.isSkinnedMesh) body = o; });
    assert.equal(body.userData.headKey, entry.key);
    assert.ok(Array.isArray(body.material) && body.material[1].name === 'native-player-face');
    assert.equal(body.material[1].map, kit.head.texture);
    assert.equal(body.geometry.groups.length, 2);
    assert.ok(body.geometry.groups[1].count > 3000, 'the head\'s triangles use the face material');
    assert.equal(model.getObjectByName('native-player-brows-1'), undefined, 'the face texture has its own brows');
    // The face moved (somewhere by a few millimetres or more), but not wildly.
    let plainBody;
    plain.traverse(o => { if (!plainBody && o.isSkinnedMesh) plainBody = o; });
    const a = body.geometry.getAttribute('position'), b = plainBody.geometry.getAttribute('position');
    let biggest = 0;
    for (let i = 0; i < a.count; i++) biggest = Math.max(biggest, Math.hypot(a.getX(i) - b.getX(i), a.getY(i) - b.getY(i), a.getZ(i) - b.getZ(i)));
    assert.ok(biggest > 0.004 && biggest < 0.03, `head reshaped within reason (${biggest.toFixed(4)})`);
    // Eyes still sit in the sockets, with the face's own iris colour.
    const head = model.getObjectByName('head').getWorldPosition(new THREE.Vector3());
    const eye = model.getObjectByName('native-player-eye-left-1').getWorldPosition(new THREE.Vector3()).sub(head);
    assert.ok(Math.abs(eye.x - 0.03) < 0.006 && Math.abs(eye.y - 0.039) < 0.006, 'eye in its socket');
    assert.equal(model.getObjectByName('native-player-eye-left-1').userData.eyeColor, 'from-face');
    // Hair still grows from the (reshaped) head.
    assert.ok(model.getObjectByName('native-cropped-hair'));
  }
  // A head made for a different model is ignored (sculpted face instead).
  const model = await nativePlayerTemplate('male');
  const wrong = { ...headFor(manifest.heads[0].key), vertexCount: 123 };
  nativeKit.dressNativePlayer(model, 0xffffff, false, { ...nativeKit.BROADCAST_PLAYER_KITS[0], head: wrong }, 0);
  let body;
  model.traverse(o => { if (!body && o.isSkinnedMesh) body = o; });
  assert.equal(body.userData.headKey, undefined);
  assert.ok(!Array.isArray(body.material));
});
