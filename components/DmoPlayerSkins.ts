import * as THREE from 'three';

/**
 * Photo skins for the native player's body, from MakeHuman's CC0 skin packs
 * (static.makehumancommunity.org/assets/assetpacks). The player model uses
 * MakeHuman's UV layout, so the skins fit it as they are. Built offline by
 * scripts/player_bodies/build_player_skins.py. The face still comes from the
 * player head library; the photo skin covers arms, legs, hands, neck and ears.
 *
 * Each player gets the skin closest to their complexion, tinted the rest of
 * the way so the body matches the face exactly.
 */
export type SkinManifest = {
  version: number;
  size: number;
  skins: { key: string; file: string; gender: 'male' | 'female' | 'both'; mean: [number, number, number]; credit: string }[];
};

export type PlayerSkin = {
  key: string;
  texture: THREE.Texture;
  detailNormal: THREE.Texture | null;
  /** The skin's own average limb colour (linear sRGB 0..1, as stored). */
  mean: THREE.Color;
};

const SKIN_DIRECTORY = 'player-skins';

function lightness(color: THREE.Color) {
  return 0.3 * color.r + 0.59 * color.g + 0.11 * color.b;
}

/** The skin closest to a complexion (lightness first, then warmth). */
export function choosePlayerSkin(
  skins: SkinManifest['skins'], gender: 'male' | 'female', complexion: number | null | undefined,
) {
  const pool = skins.filter(skin => skin.gender === gender || skin.gender === 'both');
  if (!pool.length) return null;
  const target = new THREE.Color(complexion ?? 0xcda080);
  return pool.reduce((best, skin) => {
    const score = (entry: typeof skin) => {
      const mean = new THREE.Color().setRGB(entry.mean[0], entry.mean[1], entry.mean[2], THREE.SRGBColorSpace);
      return Math.abs(lightness(mean) - lightness(target)) * 3
        + Math.abs((mean.r - mean.b) - (target.r - target.b));
    };
    return score(skin) < score(best) ? skin : best;
  }).key;
}

/** How to tint a skin so its limbs average out at the player's complexion. */
export function skinTintFor(skin: PlayerSkin, complexion: number) {
  const target = new THREE.Color(complexion);
  const clampChannel = (value: number) => THREE.MathUtils.clamp(value, 0.55, 1.6);
  return new THREE.Color(
    clampChannel(target.r / Math.max(skin.mean.r, 0.02)),
    clampChannel(target.g / Math.max(skin.mean.g, 0.02)),
    clampChannel(target.b / Math.max(skin.mean.b, 0.02)),
  );
}

/** Load this match's two body skins (null where unavailable). */
export async function loadPlayerSkins(
  gender: 'male' | 'female',
  complexions: (number | null | undefined)[],
  signal?: AbortSignal,
  assetBase = '/models/dmo-humans',
): Promise<(PlayerSkin | null)[]> {
  const base = `${assetBase.replace(/\/$/, '')}/${SKIN_DIRECTORY}`;
  const response = await fetch(`${base}/player-skins.json`, { signal });
  if (!response.ok) throw new Error('Player skins are not available.');
  const manifest = await response.json() as SkinManifest;
  const loader = new THREE.TextureLoader();
  const textures = new Map<string, Promise<THREE.Texture | null>>();
  const load = (file: string, colour: boolean) => {
    if (!textures.has(file)) {
      textures.set(file, loader.loadAsync(`${base}/${file}`).then(texture => {
        if (colour) texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        // MakeHuman UVs keep their own V direction in the GLB, like the model.
        texture.flipY = false;
        // The original MakeHuman UVs live in the body's second UV set.
        texture.channel = 1;
        return texture;
      }).catch(() => null));
    }
    return textures.get(file)!;
  };
  const detailNormal = load('skin-detail-normal.jpg', false);
  return Promise.all(complexions.map(async complexion => {
    const key = choosePlayerSkin(manifest.skins, gender, complexion);
    const entry = manifest.skins.find(skin => skin.key === key);
    if (!entry) return null;
    const texture = await load(entry.file, true);
    if (!texture) return null;
    // Means are stored as sRGB bytes / 255; materials work in linear colour.
    const mean = new THREE.Color().setRGB(entry.mean[0], entry.mean[1], entry.mean[2], THREE.SRGBColorSpace);
    return { key: entry.key, texture, detailNormal: await detailNormal, mean } satisfies PlayerSkin;
  }));
}
