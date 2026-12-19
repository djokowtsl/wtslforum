export type DmoGraphicsRecovery = { failures: number[]; total: number };
export const DMO_GRAPHICS_FAILURE_WINDOW_MS: number;
export const DMO_GRAPHICS_MAX_REBUILDS: number;
export function createDmoGraphicsRecovery(): DmoGraphicsRecovery;
export function planDmoGraphicsRecovery(
  state: DmoGraphicsRecovery,
  now: number,
  neverDrawn?: boolean,
): { state: DmoGraphicsRecovery; action: 'rebuild' | 'fallback'; delayMs: number };
export function dmoGraphicsPixelScale(state: DmoGraphicsRecovery): number;
export function dmoGraphicsShadowsAllowed(state: DmoGraphicsRecovery): boolean;
export function dmoGraphicsExtraSpectators(state: DmoGraphicsRecovery): number;
