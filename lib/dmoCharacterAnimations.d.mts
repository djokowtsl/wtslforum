import type { NativeMotionCatalog, NativeMotionCatalogClip, NativeMotionPicks } from './nativeMotionCatalogData';

export type DmoRosterAnimationStroke =
  'forehand' | 'backhand' | 'serve' | 'slice-forehand' | 'slice-backhand';
export type DmoRosterAnimations = Record<DmoRosterAnimationStroke, string | null>;

export const DMO_ROSTER_ANIMATION_STROKES: readonly DmoRosterAnimationStroke[];
export function dmoCharacterRosterAnimations(characterName: string | null | undefined): DmoRosterAnimations | null;
export function dmoCatalogClipAnimationName(clip: NativeMotionCatalogClip | null | undefined): string;
export function dmoCatalogClipForAnimation(
  catalog: NativeMotionCatalog,
  animationName: string | null | undefined,
): NativeMotionCatalogClip | null;
export function dmoRosterCharacterClips(
  catalog: NativeMotionCatalog | null | undefined,
  characterName: string | null | undefined,
): Partial<Record<DmoRosterAnimationStroke, NativeMotionCatalogClip>>;
export function dmoReconcileSavedCharacterPicks(
  catalog: NativeMotionCatalog | null | undefined,
  characterName: string | null | undefined,
  savedPicks: NativeMotionPicks | null | undefined,
): NativeMotionPicks;
