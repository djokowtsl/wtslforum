import characterAnimations from '../public/dmo-character-animations.json' with { type: 'json' };
import { dmoCharacterNameKey } from './dmoCharacterAppearance.mjs';

/**
 * The XKT(WTSL) roster's own animations (regenerate the JSON with
 * scripts/update-character-animations.mjs on every WTSL release), so replays
 * and live streams play each character with the animations the game uses.
 */
export const DMO_ROSTER_ANIMATION_STROKES = Object.freeze([
  'forehand', 'backhand', 'serve', 'slice-forehand', 'slice-backhand',
]);

/** The roster animation name for each stroke, or null for the game's own. */
export function dmoCharacterRosterAnimations(characterName) {
  const key = dmoCharacterNameKey(characterName);
  return (key && characterAnimations.characters[key]?.strokes) || null;
}

function animationNameKey(value) {
  return String(value ?? '').trim().toLocaleLowerCase('en-GB');
}

/**
 * The Tennis Elbow animation a catalog clip was converted from. A clip's
 * originalClipName is "<file>~<animation>", e.g. "Kyrgios-FH_v2.fbx~Kyrgios-FH_v2".
 */
export function dmoCatalogClipAnimationName(clip) {
  const original = String(clip?.originalClipName ?? '');
  const tilde = original.lastIndexOf('~');
  return tilde >= 0 ? original.slice(tilde + 1) : (clip?.sourceBundle ?? '');
}

/**
 * Catalog clips by animation name. Each name keeps one clip: a visible,
 * regular clip before a hidden one or an acceleration variant.
 */
const clipsByCatalog = new WeakMap();
function catalogClipsByAnimation(catalog) {
  let byName = clipsByCatalog.get(catalog);
  if (byName) return byName;
  byName = new Map();
  const rank = (clip) => (clip.hidden ? 2 : 0) + (clip.accelerationVariant ? 1 : 0);
  for (const clip of catalog?.clips ?? []) {
    const key = animationNameKey(dmoCatalogClipAnimationName(clip));
    if (!key) continue;
    const current = byName.get(key);
    if (!current || rank(clip) < rank(current)) byName.set(key, clip);
  }
  clipsByCatalog.set(catalog, byName);
  return byName;
}

/** The catalog clip converted from a Tennis Elbow animation, if it is bundled. */
export function dmoCatalogClipForAnimation(catalog, animationName) {
  const key = animationNameKey(animationName);
  return key ? catalogClipsByAnimation(catalog).get(key) ?? null : null;
}

/**
 * The roster's clip for every stroke whose animation is in the catalog.
 * Strokes that use the game's own animations, or an animation the Forum has
 * not bundled yet, are left out so the usual choice still applies.
 */
export function dmoRosterCharacterClips(catalog, characterName) {
  const strokes = dmoCharacterRosterAnimations(characterName);
  if (!strokes || !catalog) return {};
  return Object.fromEntries(DMO_ROSTER_ANIMATION_STROKES.flatMap((stroke) => {
    const clip = strokes[stroke] ? dmoCatalogClipForAnimation(catalog, strokes[stroke]) : null;
    return clip ? [[stroke, clip]] : [];
  }));
}

/**
 * A character's saved animation profile after a roster update: a stroke saved
 * with a clip that is no longer the roster's animation for it (or a clip that
 * is no longer in the catalog) takes the roster's clip instead. Strokes the
 * roster leaves to the game, or whose new animation is not bundled yet, keep
 * what was saved.
 */
export function dmoReconcileSavedCharacterPicks(catalog, characterName, savedPicks) {
  const picks = { ...(savedPicks ?? {}) };
  if (!catalog) return picks;
  const roster = dmoRosterCharacterClips(catalog, characterName);
  const clipIds = new Set((catalog.clips ?? []).map((clip) => clip.id));
  for (const [stroke, rosterClip] of Object.entries(roster)) {
    const saved = picks[stroke];
    if (!saved || saved.clipId === rosterClip.id) continue;
    const savedClip = clipIds.has(saved.clipId)
      ? catalog.clips.find((clip) => clip.id === saved.clipId)
      : null;
    const sameAnimation = savedClip
      && animationNameKey(dmoCatalogClipAnimationName(savedClip))
        === animationNameKey(dmoCatalogClipAnimationName(rosterClip));
    if (!sameAnimation) picks[stroke] = { ...saved, clipId: rosterClip.id };
  }
  return picks;
}
