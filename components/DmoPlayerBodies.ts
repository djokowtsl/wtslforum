import * as THREE from 'three';

/**
 * Per-character body shapes for the native player, from MakeHuman's macro
 * targets (CC0, github.com/makehumancommunity/makehuman), built offline by
 * scripts/player_bodies/build_player_bodies.py. native-player.glb is itself a MakeHuman base
 * mesh, so its vertices line up with MakeHuman's.
 *
 * Each gender file holds six corner shapes (muscle average/max x weight
 * min/average/max) at the native body's stature. A player's height and weight
 * from the WTSL mod give a muscle and weight setting; the corners are blended
 * the same way MakeHuman blends them. Height itself stays with the existing
 * character scale. Joints move with the surface around them. The shape is
 * applied to the body in DmoNativeKit (applyPlayerBody).
 */
export type BodyManifest = {
  version: number;
  vertexCount: number;
  joints: string[];
  muscles: number[];
  weights: number[];
  unit: number;
  genders: Record<'male' | 'female', { file: string; bmi: number[]; heightM: number }>;
};

export type PlayerBodyShape = {
  vertexCount: number;
  /** Per-vertex move in model space (metres), xyz. */
  displacement: Float32Array;
  /** Joint moves in model space (metres). */
  joints: Map<string, THREE.Vector3>;
  muscle: number;
  weight: number;
};

type BodyData = { manifest: BodyManifest; fields: Int16Array[]; joints: Float32Array[] };

const BODY_DIRECTORY = 'player-bodies';
/** Median tour BMI in the WTSL character files (male, female). */
const TOUR_BMI = { male: 23, female: 21.2 } as const;
/** The tour-median player: a little above MakeHuman's average weight, athletic muscle. */
const MEDIAN_WEIGHT = 0.55;
const BASE_MUSCLE = { male: 0.74, female: 0.66 } as const;

const clamp = THREE.MathUtils.clamp;

/** MakeHuman's split of a 0..1 slider into its min/average/max targets. */
function sliderWeights(value: number): [number, number, number] {
  if (value < 0.5) {
    const low = Math.max(0, 1 - value * 2);
    return [low, 1 - low, 0];
  }
  const high = Math.max(0, value * 2 - 1);
  return [0, 1 - high, high];
}

/** Blend weights for the six corners (muscle avg/max x weight min/avg/max). */
export function bodyCornerWeights(muscle: number, weight: number) {
  const m = clamp(muscle, 0.5, 1);
  const high = m * 2 - 1;
  const muscleWeights = [1 - high, high];
  const weightWeights = sliderWeights(clamp(weight, 0, 1));
  return muscleWeights.flatMap(mw => weightWeights.map(ww => mw * ww));
}

function cornerBmi(bmi: number[], muscle: number, weight: number) {
  return bodyCornerWeights(muscle, weight).reduce((sum, w, i) => sum + w * bmi[i], 0);
}

/**
 * MakeHuman muscle and weight settings for a player. Heavier-for-height
 * players carry more muscle as well as more mass; lighter ones are leaner.
 */
export function bodySettingsFor(
  gender: 'male' | 'female', heightCm: number | null | undefined, weightKg: number | null | undefined, bmiTable: number[],
) {
  const median = TOUR_BMI[gender];
  const bmi = heightCm && weightKg && heightCm > 0 && weightKg > 0
    ? weightKg / ((heightCm / 100) ** 2)
    : median;
  const relative = clamp(bmi / median, 0.8, 1.25);
  const muscle = clamp(BASE_MUSCLE[gender] + 0.5 * (relative - 1), 0.55, 0.95);
  const target = cornerBmi(bmiTable, muscle, MEDIAN_WEIGHT) * relative;
  let low = 0, high = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (cornerBmi(bmiTable, muscle, mid) < target) low = mid; else high = mid;
  }
  return { muscle, weight: clamp((low + high) / 2, 0.15, 0.95) };
}

export function parsePlayerBodyData(manifest: BodyManifest, data: ArrayBuffer): Omit<BodyData, 'manifest'> {
  const view = new DataView(data);
  const magic = String.fromCharCode(...new Uint8Array(data, 0, 4));
  if (magic !== 'WTBS' || view.getUint32(4, true) !== 1) throw new Error('Unknown player body format.');
  const vertexCount = view.getUint32(8, true);
  const jointCount = view.getUint32(12, true);
  const corners = manifest.muscles.length * manifest.weights.length;
  if (vertexCount !== manifest.vertexCount || jointCount !== manifest.joints.length) {
    throw new Error('Player body manifest does not match its data.');
  }
  const fieldBytes = vertexCount * 6;
  const jointBytes = jointCount * 12;
  if (data.byteLength < 16 + corners * (fieldBytes + jointBytes)) throw new Error('Player body data is truncated.');
  const fields: Int16Array[] = [];
  const joints: Float32Array[] = [];
  for (let c = 0; c < corners; c++) fields.push(new Int16Array(data.slice(16 + c * fieldBytes, 16 + (c + 1) * fieldBytes)));
  const jointStart = 16 + corners * fieldBytes;
  for (let c = 0; c < corners; c++) {
    joints.push(new Float32Array(data.slice(jointStart + c * jointBytes, jointStart + (c + 1) * jointBytes)));
  }
  return { fields, joints };
}

/** Blend one player's body from the gender's corner shapes. */
export function blendPlayerBody(
  data: BodyData, gender: 'male' | 'female', heightCm: number | null | undefined, weightKg: number | null | undefined,
): PlayerBodyShape {
  const { manifest } = data;
  const { muscle, weight } = bodySettingsFor(gender, heightCm, weightKg, manifest.genders[gender].bmi);
  const corner = bodyCornerWeights(muscle, weight);
  const displacement = new Float32Array(manifest.vertexCount * 3);
  const jointMoves = new Float32Array(manifest.joints.length * 3);
  corner.forEach((w, c) => {
    if (w < 1e-6) return;
    const field = data.fields[c];
    const scale = w * manifest.unit;
    for (let i = 0; i < displacement.length; i++) displacement[i] += field[i] * scale;
    const joint = data.joints[c];
    for (let i = 0; i < jointMoves.length; i++) jointMoves[i] += joint[i] * w;
  });
  const joints = new Map(manifest.joints.map((name, i) =>
    [name, new THREE.Vector3(jointMoves[i * 3], jointMoves[i * 3 + 1], jointMoves[i * 3 + 2])]));
  return { vertexCount: manifest.vertexCount, displacement, joints, muscle, weight };
}

/** Load body shapes for this match's two players (null where unavailable). */
export async function loadPlayerBodies(
  gender: 'male' | 'female',
  players: readonly ({ heightCm?: number | null; weightKg?: number | null } | null | undefined)[],
  signal?: AbortSignal,
  assetBase = '/models/dmo-humans',
): Promise<(PlayerBodyShape | null)[]> {
  const base = `${assetBase.replace(/\/$/, '')}/${BODY_DIRECTORY}`;
  const manifestResponse = await fetch(`${base}/player-bodies.json`, { signal });
  if (!manifestResponse.ok) throw new Error('Player bodies are not available.');
  const manifest = await manifestResponse.json() as BodyManifest;
  const entry = manifest.genders[gender];
  if (!entry) throw new Error('No player bodies for this tour.');
  const binary = await fetch(`${base}/${entry.file}`, { signal });
  if (!binary.ok) throw new Error('Player bodies are not available.');
  const data = { manifest, ...parsePlayerBodyData(manifest, await binary.arrayBuffer()) };
  return players.map(player => blendPlayerBody(data, gender, player?.heightCm, player?.weightKg));
}
