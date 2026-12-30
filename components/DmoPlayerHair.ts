import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Hair for the native player from MakeHuman's CC0 system assets
 * (static.makehumancommunity.org/assets/assetpacks). Each style was fitted to
 * the native head offline with MakeHuman's own fitting data
 * (scripts/player_bodies/build_player_hair.py), so it sits on the scalp. The
 * strand textures are neutral grey and take each player's hair colour.
 *
 * Styles MakeHuman has no good tennis equivalent for (afro, man bun, flow,
 * braids, bun, bob, pixie, curls, puffs) keep the sculpted hair. DmoNativeKit puts the
 * hair on the body (attachPlayerHair).
 */
export type MakeHumanHairStyle =
  | 'short01' | 'short02' | 'short04' | 'ponytail01';

const HAIR_DIRECTORY = 'player-hair';

const STYLE_ASSETS: Record<string, MakeHumanHairStyle> = {
  // ATP
  'short-crop': 'short04',
  'buzz-cut': 'short04',
  'swept-back': 'short04',
  'textured-crop': 'short02',
  'curly-top': 'short02',
  'side-part': 'short01',
  quiff: 'short01',
  // WTA
  swept: 'ponytail01',
  ponytail: 'ponytail01',
  'high-ponytail': 'ponytail01',
  'low-ponytail': 'ponytail01',
};

export function makeHumanHairFor(style: string): MakeHumanHairStyle | null {
  return STYLE_ASSETS[style] ?? null;
}

export type PlayerHair = { style: MakeHumanHairStyle; template: THREE.Mesh };

/** Load each player's hair (null where their style keeps sculpted hair or the file is missing). */
export async function loadPlayerHair(
  styles: string[],
  signal?: AbortSignal,
  assetBase = '/models/dmo-humans',
): Promise<(PlayerHair | null)[]> {
  const base = `${assetBase.replace(/\/$/, '')}/${HAIR_DIRECTORY}`;
  const loader = new GLTFLoader();
  const cache = new Map<MakeHumanHairStyle, Promise<THREE.Mesh | null>>();
  return Promise.all(styles.map(async (style) => {
    const asset = makeHumanHairFor(style);
    if (!asset) return null;
    if (!cache.has(asset)) {
      cache.set(asset, (async () => {
        const response = await fetch(`${base}/${asset}.glb`, { signal });
        if (!response.ok) return null;
        const gltf = await loader.parseAsync(await response.arrayBuffer(), '');
        let mesh: THREE.Mesh | null = null;
        gltf.scene.traverse(object => { if (!mesh && object instanceof THREE.Mesh) mesh = object; });
        return mesh;
      })().catch(() => null));
    }
    const template = await cache.get(asset)!;
    return template ? { style: asset, template } : null;
  }));
}
