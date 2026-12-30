import * as THREE from 'three';
import type { Te4CourtSurface } from '@/lib/te4DmoTypes';

/**
 * Generated court surface maps: colour, relief (normal map) and roughness, so the court reads as
 * acrylic hard court, brushed clay or mown grass instead of flat paint. Everything is drawn in the
 * browser (no image downloads) and is deterministic per surface and region.
 *
 * Playing region UVs: u runs along the court (baseline to baseline), v across it.
 */

export type CourtRegion = 'playing' | 'runoff';
export type CourtSurfaceMaps = { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture; repeat: number };

const W = 1024;
const H = 512;

function rng(seedText: string) {
  let seed = seedText.split('').reduce((v, ch) => (v * 31 + ch.charCodeAt(0)) >>> 0, 2166136261);
  return () => {
    seed = (seed * 1_664_525 + 1_013_904_223) >>> 0;
    return seed / 0x1_0000_0000;
  };
}

/** Tileable value noise on a W x H grid with the given cell size. */
function valueNoise(random: () => number, cell: number) {
  const gw = Math.ceil(W / cell), gh = Math.ceil(H / cell);
  const grid = new Float32Array(gw * gh).map(() => random());
  const at = (x: number, y: number) => grid[((y + gh) % gh) * gw + ((x + gw) % gw)];
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const gy = y / cell, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy);
    for (let x = 0; x < W; x++) {
      const gx = x / cell, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx);
      const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
      const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
      out[y * W + x] = a + (b - a) * sy;
    }
  }
  return out;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** How worn a point of the playing area is: behind both baselines and down the middle. */
function wearAt(u: number, v: number, surface: Te4CourtSurface) {
  const centre = Math.exp(-Math.pow((v - 0.5) / 0.16, 2));
  const baseline = Math.max(Math.exp(-Math.pow((u - 0.015) / 0.05, 2)), Math.exp(-Math.pow((u - 0.985) / 0.05, 2)));
  const service = surface === 'grass'
    ? Math.max(Math.exp(-Math.pow((u - 0.23) / 0.03, 2)), Math.exp(-Math.pow((u - 0.77) / 0.03, 2))) * 0.35
    : 0;
  return Math.min(1, baseline * centre + service * centre);
}

function makeTexture(canvas: HTMLCanvasElement, color: boolean) {
  const t = new THREE.CanvasTexture(canvas);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16; // clamped to what the device supports; keeps the court sharp at low camera angles
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function buildCourtSurfaceMaps(surface: Te4CourtSurface, region: CourtRegion, baseHex: string): CourtSurfaceMaps | null {
  if (typeof document === 'undefined') return null;
  const random = rng(`${surface}:${region}`);
  const kind = surface === 'clay' || surface === 'grass' ? surface : 'hard';
  // Fine grain repeats across the court; wear patterns are drawn once over the playing area.
  const repeat = region === 'runoff' ? 6 : 1;
  const fine = valueNoise(random, kind === 'hard' ? 2 : kind === 'clay' ? 3 : 2);
  const medium = valueNoise(random, kind === 'grass' ? 24 : 40);
  const broad = valueNoise(random, 160);
  const [br, bg, bb] = hexToRgb(baseHex);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = W; colorCanvas.height = H;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W; roughCanvas.height = H;
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = W; normalCanvas.height = H;
  const cctx = colorCanvas.getContext('2d'), rctx = roughCanvas.getContext('2d'), nctx = normalCanvas.getContext('2d');
  if (!cctx || !rctx || !nctx) return null;
  const color = cctx.createImageData?.(W, H), rough = rctx.createImageData?.(W, H), normal = nctx.createImageData?.(W, H);
  // No pixel access (very old browsers, test doubles): the caller keeps the plain fallback texture.
  if (!color?.data || !rough?.data || !normal?.data) return null;
  const height = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const i = y * W + x, u = x / W;
      const wear = region === 'playing' ? wearAt(u, v, kind) : 0;
      let shade = 1, r = br, g = bg, b = bb, rough01 = 0.8, h = fine[i];
      if (kind === 'hard') {
        // acrylic with sand grain: tiny lighter/darker grains, slightly glossier where worn
        shade = 0.975 + fine[i] * 0.04 + (medium[i] - 0.5) * 0.025 + (broad[i] - 0.5) * 0.04;
        shade += wear * 0.06;                        // rubbed paint behind the baseline looks lighter
        rough01 = 0.78 - wear * 0.18 + (fine[i] - 0.5) * 0.12;
        h = fine[i] * 0.8 + medium[i] * 0.2;
      } else if (kind === 'clay') {
        // brushed clay: loose grains, broad damp/dry variation, darker sliding marks near the baselines
        shade = 0.9 + fine[i] * 0.16 + (broad[i] - 0.5) * 0.14 + (medium[i] - 0.5) * 0.06;
        const marks = region === 'playing' ? wear * (medium[(y * W + ((x * 7) % W))] > 0.62 ? 1 : 0.3) : 0;
        shade -= marks * 0.14;
        rough01 = 0.93 + (fine[i] - 0.5) * 0.08;
        h = fine[i] * 0.6 + medium[i] * 0.4;
      } else {
        // mown grass: blade noise, alternating mowing stripes, brown worn patches
        const stripe = region === 'playing' ? (Math.floor(u * 12) % 2 === 0 ? 1.06 : 0.95) : 1;
        shade = (0.86 + fine[i] * 0.22 + (medium[i] - 0.5) * 0.1) * stripe;
        const bare = Math.min(1, wear * 1.3) * (0.6 + broad[i] * 0.4);
        r = br + (176 - br) * bare * 0.6; g = bg + (150 - bg) * bare * 0.45; b = bb + (100 - bb) * bare * 0.6;
        rough01 = 0.9 - bare * 0.05;
        h = fine[i];
      }
      const o = i * 4;
      color.data[o] = Math.max(0, Math.min(255, r * shade));
      color.data[o + 1] = Math.max(0, Math.min(255, g * shade));
      color.data[o + 2] = Math.max(0, Math.min(255, b * shade));
      color.data[o + 3] = 255;
      const rv = Math.max(0, Math.min(255, rough01 * 255));
      rough.data[o] = rv; rough.data[o + 1] = rv; rough.data[o + 2] = rv; rough.data[o + 3] = 255;
      height[i] = h;
    }
  }
  // Relief: normals from the height field (stronger on clay and grass than on acrylic).
  const strength = kind === 'hard' ? 0.7 : kind === 'clay' ? 2.6 : 3.2;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const dx = (height[y * W + ((x + 1) % W)] - height[y * W + ((x - 1 + W) % W)]) * strength;
      const dy = (height[((y + 1) % H) * W + x] - height[((y - 1 + H) % H) * W + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const o = i * 4;
      normal.data[o] = (-dx / len * 0.5 + 0.5) * 255;
      normal.data[o + 1] = (dy / len * 0.5 + 0.5) * 255;
      normal.data[o + 2] = (1 / len * 0.5 + 0.5) * 255;
      normal.data[o + 3] = 255;
    }
  }
  cctx.putImageData(color, 0, 0);
  rctx.putImageData(rough, 0, 0);
  nctx.putImageData(normal, 0, 0);
  const maps = { map: makeTexture(colorCanvas, true), normalMap: makeTexture(normalCanvas, false), roughnessMap: makeTexture(roughCanvas, false), repeat };
  [maps.map, maps.normalMap, maps.roughnessMap].forEach(t => t.repeat.set(repeat, repeat * (region === 'runoff' ? 0.55 : 1)));
  return maps;
}

/** Court material with the generated maps; null when maps can't be drawn (server, no canvas). */
export function courtSurfaceMaterial(surface: Te4CourtSurface, region: CourtRegion, baseHex: string) {
  const maps = buildCourtSurfaceMaps(surface, region, baseHex);
  if (!maps) return null;
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: maps.map,
    normalMap: maps.normalMap,
    // acrylic is smooth; clay and grass get more visible relief
    normalScale: new THREE.Vector2(surface === 'clay' || surface === 'grass' ? 0.55 : 0.25, surface === 'clay' || surface === 'grass' ? 0.55 : 0.25),
    roughnessMap: maps.roughnessMap,
    roughness: 1,
    metalness: 0,
  });
}
