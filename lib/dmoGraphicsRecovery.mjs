// What the 3D court does when the device's graphics fail part-way through a
// match. Phones take graphics memory back from a page without warning (a lost
// WebGL context), so one failure is normal and must not end the 3D view.

/** Failures this close together count as the same bad spell. */
export const DMO_GRAPHICS_FAILURE_WINDOW_MS = 60_000;
/** Rebuilds tried in one bad spell before using the simplified court. */
export const DMO_GRAPHICS_MAX_REBUILDS = 3;

const REBUILD_DELAYS_MS = [250, 1_000, 2_500];
const PIXEL_SCALES = [1, 0.75, 0.6, 0.5];

export function createDmoGraphicsRecovery() {
  return { failures: [], total: 0 };
}

/**
 * Record a graphics failure and decide what to do about it.
 * `neverDrawn`: the device could not start 3D at all, so retrying won't help.
 */
export function planDmoGraphicsRecovery(state, now, neverDrawn = false) {
  const recent = state.failures.filter((at) => now - at < DMO_GRAPHICS_FAILURE_WINDOW_MS);
  const next = { failures: [...recent, now], total: state.total + 1 };
  if (neverDrawn || recent.length >= DMO_GRAPHICS_MAX_REBUILDS) {
    return { state: next, action: 'fallback', delayMs: 0 };
  }
  return { state: next, action: 'rebuild', delayMs: REBUILD_DELAYS_MS[recent.length] };
}

/** Each failure makes the rebuilt court lighter, so it is less likely to fail again. */
export function dmoGraphicsPixelScale(state) {
  return PIXEL_SCALES[Math.min(state.total, PIXEL_SCALES.length - 1)];
}

/** Shadows are the next-largest saving, dropped from the second failure. */
export function dmoGraphicsShadowsAllowed(state) {
  return state.total < 2;
}

/**
 * How many of the extra crowd characters to load. Each brings its own textures,
 * so fewer of them frees the most memory; the seats stay just as full.
 */
export function dmoGraphicsExtraSpectators(state) {
  if (state.total === 0) return Number.POSITIVE_INFINITY;
  return state.total === 1 ? 4 : 0;
}
