import type { Te4CourtSurface } from './te4DmoTypes';
import type { LiveCourtFootworkEvent, LiveCourtMotionEvent, LiveCourtSample } from './liveCourtMotion';
import { courtSurfaceSoundProfile } from './te4DmoSurface';

export type CourtEffectKind = 'racket' | 'bounce' | 'footstep' | 'slide';
type CourtSoundSurface = Te4CourtSurface | 'indoor';
type SurfaceAudioSamples = Partial<Record<CourtSoundSurface, AudioBuffer[]>>;
export type CourtEffectSamples = Partial<Record<CourtEffectKind, SurfaceAudioSamples>>;
export type CourtSoundEvent = { frame: number; kind: CourtEffectKind; player?: 1 | 2 };

export type FootstepContactState = { frame: number; airborne: [boolean, boolean] };

/** Follow the rendered feet: one cue when a lifted foot plants, never a timed loop. */
export function updateLiveCourtFootstepContact(
  state: FootstepContactState,
  frame: number,
  lifts: [number, number],
  enabled: boolean,
  frameRate = 60,
): boolean {
  if (frame === state.frame) return false;
  const continuous = Number.isFinite(state.frame)
    && frame > state.frame && frame - state.frame <= frameRate * 0.12;
  state.frame = frame;
  let contact = false;
  lifts.forEach((lift, index) => {
    if (!continuous || !enabled) state.airborne[index] = false;
    if (enabled && lift > 0.006) state.airborne[index] = true;
    if (lift <= 0.001) {
      contact ||= continuous && enabled && state.airborne[index];
      state.airborne[index] = false;
    }
  });
  return contact;
}

/** Fill missing contact cues from the same recorded timeline used for animation. */
export function deriveLiveCourtSoundEvents(
  source: CourtSoundEvent[],
  shots: LiveCourtMotionEvent[],
  footwork: LiveCourtFootworkEvent[],
  samples: LiveCourtSample[],
  frameRate = 60,
): CourtSoundEvent[] {
  const fps = Number.isFinite(frameRate) && frameRate > 0 ? frameRate : 60;
  // Slides come only from the rendered footwork; old recorded slide cues are ignored.
  const playableKinds = new Set<string>(['racket', 'bounce', 'footstep']);
  const events: CourtSoundEvent[] = [
    ...source.filter(event => playableKinds.has(event.kind)),
    ...footwork.map(event => ({
      frame: event.frame,
      kind: event.kind,
      player: event.player,
    })),
    ...shots.filter(event => event.kind === 'shot').map(event => ({
      frame: event.frame, kind: 'racket' as const, player: event.player,
    })),
  ];
  let phaseIndex = -1;
  for (let index = 1; index < samples.length - 1; index += 1) {
    const before = samples[index - 1];
    const current = samples[index];
    const after = samples[index + 1];
    while (phaseIndex + 1 < shots.length && shots[phaseIndex + 1].frame <= current.frame) phaseIndex += 1;
    if (shots.length && (phaseIndex < 0 || shots[phaseIndex].kind !== 'shot')) continue;
    if (current.frame <= before.frame || after.frame <= current.frame
      || current.frame - before.frame > fps * 0.2 || after.frame - current.frame > fps * 0.2) continue;
    const height = current.values[2] * 0.01;
    const descent = (before.values[2] - current.values[2]) * 0.01;
    const ascent = (after.values[2] - current.values[2]) * 0.01;
    if (height >= 0 && height <= 0.35 && descent > 0.015 && ascent > 0.015) {
      events.push({ frame: current.frame, kind: 'bounce' });
    }
  }
  events.sort((a, b) => a.frame - b.frame || a.kind.localeCompare(b.kind));
  const lastByKind = new Map<string, number>();
  return events.filter(event => {
    if (!Number.isFinite(event.frame) || event.frame < 0) return false;
    // Source contacts and reconstructed contacts must never sound twice.
    const perPlayer = event.kind === 'footstep' || event.kind === 'slide';
    const key = `${event.kind}:${perPlayer ? event.player ?? '' : ''}`;
    const previous = lastByKind.get(key);
    const spacing = event.kind === 'slide' ? fps * 0.4 : fps * 0.06;
    if (previous !== undefined && event.frame - previous <= spacing) return false;
    lastByKind.set(key, event.frame);
    return true;
  });
}

const effectBuffers = new WeakMap<BaseAudioContext, Map<string, AudioBuffer[]>>();
const effectBuses = new WeakMap<BaseAudioContext, DynamicsCompressorNode>();
// Audio-only spacing across both players and both recorded/derived event sources.
// Merge coincident contacts, without imposing a cadence on the movement animation.
const lastFootstepStarts = new WeakMap<BaseAudioContext, number>();
const MIN_FOOTSTEP_INTERVAL_SECONDS = 0.08;
const racketAssets: Record<'hard' | 'clay' | 'grass' | 'indoor', string[]> = {
  hard: Array.from({ length: 6 }, (_, index) => `/audio/xkt/court/racket/hard-${String(index + 1).padStart(2, '0')}.mp3`),
  clay: Array.from({ length: 6 }, (_, index) => `/audio/xkt/court/racket/clay-${String(index + 1).padStart(2, '0')}.mp3`),
  grass: Array.from({ length: 6 }, (_, index) => `/audio/xkt/court/racket/grass-${String(index + 1).padStart(2, '0')}.mp3`),
  indoor: Array.from({ length: 6 }, (_, index) => `/audio/xkt/court/racket/indoor-${String(index + 1).padStart(2, '0')}.mp3`),
};

const bounceAssets: Record<'hard' | 'clay' | 'grass' | 'indoor', string[]> = {
  hard: Array.from({ length: 3 }, (_, index) => `/audio/xkt/court/bounce/hard-${String(index + 1).padStart(2, '0')}.mp3`),
  clay: Array.from({ length: 3 }, (_, index) => `/audio/xkt/court/bounce/clay-${String(index + 1).padStart(2, '0')}.mp3`),
  grass: Array.from({ length: 3 }, (_, index) => `/audio/xkt/court/bounce/grass-${String(index + 1).padStart(2, '0')}.mp3`),
  indoor: Array.from({ length: 3 }, (_, index) => `/audio/xkt/court/bounce/indoor-${String(index + 1).padStart(2, '0')}.mp3`),
};

/**
 * Hard-court slides: "Realistic Hard Court Sliding Sounds" by Gyrmik (TE4 mod.io mod 6272289),
 * used with the author's permission. See public/audio/xkt/court/slide/CREDITS.md.
 * The pack only covers hard courts, so clay and grass slides stay silent.
 */
const slideAssets = Array.from({ length: 10 }, (_, index) =>
  `/audio/xkt/court/slide/hard-${String(index + 1).padStart(2, '0')}.mp3`);
const SLIDE_SURFACES: ReadonlySet<Te4CourtSurface> = new Set(['hard', 'unknown']);

async function loadAudioBuffer(
  context: BaseAudioContext,
  url: string,
  fetcher: (url: string) => Promise<Response>,
): Promise<AudioBuffer> {
  const response = await fetcher(url);
  if (!response.ok) throw new Error(`Court sound unavailable: ${url}`);
  return context.decodeAudioData(await response.arrayBuffer());
}

export async function loadCourtEffectSamples(
  context: BaseAudioContext,
  fetcher: (url: string) => Promise<Response> = url => fetch(url),
): Promise<{ samples: CourtEffectSamples; missing: CourtEffectKind[] }> {
  const samples: CourtEffectSamples = {};
  const missing: CourtEffectKind[] = [];
  const loadSurfaceVariants = async (
    assets: Record<'hard' | 'clay' | 'grass' | 'indoor', string[]>,
  ): Promise<SurfaceAudioSamples> => {
    const loaded = await Promise.all(
      Object.entries(assets).map(async ([surface, urls]) => {
        const results = await Promise.all(urls.map(async url => {
          try {
            return await loadAudioBuffer(context, url, fetcher);
          } catch {
            return null;
          }
        }));
        return [surface, results.filter((buffer): buffer is AudioBuffer => buffer !== null)] as const;
      }),
    );
    const bySurface: SurfaceAudioSamples = Object.fromEntries(loaded);
    const hard = bySurface.hard ?? [];
    const indoor = bySurface.indoor ?? [];
    bySurface.unknown = [...hard, ...indoor];
    return bySurface;
  };

  const [racket, bounce, footstep, slide] = await Promise.all([
    loadSurfaceVariants(racketAssets),
    loadSurfaceVariants(bounceAssets),
    loadAudioBuffer(context, '/audio/dmo-court-footstep.mp3', fetcher).catch(() => null),
    Promise.all(slideAssets.map(url => loadAudioBuffer(context, url, fetcher).catch(() => null)))
      .then(buffers => buffers.filter((buffer): buffer is AudioBuffer => buffer !== null)),
  ]);
  const fallbackRacket = await loadAudioBuffer(context, '/audio/dmo-racket-impact.mp3', fetcher).catch(() => null);
  const fallbackBounce = await loadAudioBuffer(context, '/audio/dmo-ball-bounce.mp3', fetcher).catch(() => null);
  if (fallbackRacket) {
    for (const surface of ['hard', 'clay', 'grass', 'indoor', 'unknown'] as const) {
      if (!racket[surface]?.length) racket[surface] = [fallbackRacket];
    }
  }
  if (fallbackBounce) {
    for (const surface of ['hard', 'clay', 'grass', 'indoor', 'unknown'] as const) {
      if (!bounce[surface]?.length) bounce[surface] = [fallbackBounce];
    }
  }
  if (Object.values(racket).some(variants => variants?.length)) samples.racket = racket;
  else missing.push('racket');
  if (Object.values(bounce).some(variants => variants?.length)) samples.bounce = bounce;
  else missing.push('bounce');
  if (footstep) {
    const variants = [footstep];
    samples.footstep = {
      hard: variants,
      clay: variants,
      grass: variants,
      indoor: variants,
      unknown: variants,
    };
  } else {
    missing.push('footstep');
  }
  if (slide.length) samples.slide = { hard: slide, unknown: slide };
  else missing.push('slide');
  return { samples, missing };
}

function effectsBus(context: BaseAudioContext) {
  const existing = effectBuses.get(context);
  if (existing) return existing;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 18;
  compressor.ratio.value = 2.5;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.16;
  compressor.connect(context.destination);
  effectBuses.set(context, compressor);
  return compressor;
}

function seededRandom(seedText: string) {
  let seed = 2_166_136_261;
  for (const character of seedText) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 16_777_619) >>> 0;
  }
  return () => {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
    return seed / 0x1_0000_0000;
  };
}

function courtEffectDuration(kind: CourtEffectKind, surface: Te4CourtSurface) {
  const profile = courtSurfaceSoundProfile(surface);
  if (kind === 'footstep' || kind === 'slide') return 0.07;
  if (kind === 'racket') return Math.max(0.07, profile.racketDuration);
  return Math.min(0.095, profile.bounceDuration);
}

function createCourtEffectBuffer(
  context: BaseAudioContext,
  kind: CourtEffectKind,
  surface: Te4CourtSurface,
  variant: number,
) {
  const profile = courtSurfaceSoundProfile(surface);
  const duration = courtEffectDuration(kind, surface);
  const sampleRate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.ceil(sampleRate * duration), sampleRate);
  const samples = buffer.getChannelData(0);
  const random = seededRandom(`${kind}:${surface}:${variant}`);
  const isStep = kind === 'footstep';

  const modes = kind === 'racket'
    ? [
      { frequency: profile.racketHz[1], gain: profile.racketGain * 3, decay: 0.052 },
      { frequency: profile.racketHz[0], gain: profile.racketGain * 1.5, decay: 0.021 },
      { frequency: profile.racketHz[0] * 2.15, gain: profile.racketGain * 0.3, decay: 0.012 },
    ]
    : kind === 'bounce'
      ? [
        { frequency: profile.bounceHz[1], gain: profile.bounceGain * 3, decay: 0.061 },
        { frequency: profile.bounceHz[0], gain: profile.bounceGain * 1.5, decay: 0.031 },
        { frequency: profile.bounceHz[1] * 0.52, gain: profile.bounceGain * 0.5, decay: 0.076 },
      ]
        : [
          { frequency: profile.stepToneHz[1], gain: 0.18, decay: 0.046 },
          { frequency: profile.stepToneHz[0], gain: 0.075, decay: 0.022 },
        ];
  const variedModes = modes.map((mode) => ({
    ...mode,
    frequency: mode.frequency * (0.97 + random() * 0.06),
    phase: random() * Math.PI * 2,
  }));

  const nyquist = sampleRate / 2;
  const lowCutoff = Math.min(nyquist * 0.45, isStep ? profile.stepNoiseHz * 0.5
    : kind === 'racket' ? 1_100 : 500);
  const highCutoff = Math.min(nyquist * 0.9, isStep ? profile.stepNoiseHz * 2.1
    : kind === 'racket' ? 5_200 : 2_800);
  const lowAlpha = 1 - Math.exp((-2 * Math.PI * lowCutoff) / sampleRate);
  const highAlpha = 1 - Math.exp((-2 * Math.PI * highCutoff) / sampleRate);
  let lowState = 0;
  let highState = 0;
  let peak = 0;

  for (let index = 0; index < samples.length; index += 1) {
    const time = index / sampleRate;
    const attack = Math.min(1, time / 0.0016);
    const white = random() * 2 - 1;
    lowState += lowAlpha * (white - lowState);
    highState += highAlpha * (white - highState);
    const bandNoise = highState - lowState;
    const noiseEnvelope = Math.exp(-time / (kind === 'racket' ? 0.012 : isStep ? 0.022 : 0.01));
    const noiseLevel = isStep ? 0.15 : kind === 'racket' ? 0.14 : 0.12;
    const noise = bandNoise * noiseEnvelope * noiseLevel;
    const body = variedModes.reduce((sum, mode) =>
      sum + Math.sin((2 * Math.PI * mode.frequency * time) + mode.phase)
        * mode.gain * Math.exp(-time / mode.decay), 0);
    const sample = (body + noise) * attack;
    samples[index] = sample;
    peak = Math.max(peak, Math.abs(sample));
  }

  const targetPeak = kind === 'racket' ? 0.58 : kind === 'bounce' ? 0.52 : isStep ? 0.3 : 0.26;
  if (peak > 0) {
    const scale = targetPeak / peak;
    for (let index = 0; index < samples.length; index += 1) samples[index] *= scale;
  }
  return buffer;
}

function courtEffectVariants(
  context: BaseAudioContext,
  kind: CourtEffectKind,
  surface: Te4CourtSurface,
) {
  let buffers = effectBuffers.get(context);
  if (!buffers) {
    buffers = new Map();
    effectBuffers.set(context, buffers);
  }
  const key = `${kind}:${surface}`;
  const cached = buffers.get(key);
  if (cached) return cached;
  const variants = [0, 1, 2].map(variant => createCourtEffectBuffer(context, kind, surface, variant));
  buffers.set(key, variants);
  return variants;
}

const sampleSurfacePitch: Record<Te4CourtSurface, number> = {
  hard: 1.02,
  clay: 0.97,
  grass: 0.94,
  unknown: 1,
};

const sampleGain: Record<CourtEffectKind, number> = {
  racket: 0.82,
  bounce: 0.78,
  footstep: 0.06,
  // The slide recordings peak about 19 dB above the XKT bounce samples.
  slide: 0.09,
};

/** Play short court cues. Slides only sound on hard courts, and only from recorded samples. */
export function playLiveCourtEffect(
  context: BaseAudioContext,
  kind: CourtEffectKind,
  surface: Te4CourtSurface,
  volume = 0.9,
  samples: CourtEffectSamples = {},
  delaySeconds = 0,
) {
  const level = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
  if (level <= 0 || !Object.hasOwn(sampleGain, kind)) return;
  const now = context.currentTime;
  const startAt = now + Math.max(0, Number.isFinite(delaySeconds) ? delaySeconds : 0);
  if (kind === 'footstep') {
    const previous = lastFootstepStarts.get(context);
    if (previous !== undefined && startAt - previous < MIN_FOOTSTEP_INTERVAL_SECONDS) return;
  }
  if (kind === 'slide' && !SLIDE_SURFACES.has(surface)) return;
  const surfaceSamples = samples[kind];
  const matchingSamples = surfaceSamples?.[surface]
    ?? surfaceSamples?.unknown
    ?? surfaceSamples?.hard
    ?? Object.values(surfaceSamples ?? {}).find((variants): variants is AudioBuffer[] => Boolean(variants?.length));
  const sample = matchingSamples?.length
    ? matchingSamples[Math.floor(Math.random() * matchingSamples.length)]
    : null;
  // No synthesized fallback for slides: a generated hiss sounds worse than silence.
  if (kind === 'slide' && !sample) return;
  const variants = sample ? null : courtEffectVariants(context, kind, surface);
  const buffer = sample ?? variants?.[Math.floor(Math.random() * variants.length)];
  if (!buffer) return;
  if (kind === 'footstep') lastFootstepStarts.set(context, startAt);
  const source = context.createBufferSource();
  const output = context.createGain();
  source.buffer = buffer;
  source.playbackRate.value = sample
    ? (kind === 'slide' ? 0.96 + Math.random() * 0.08 : sampleSurfacePitch[surface] * (0.99 + Math.random() * 0.02))
    : 0.97 + Math.random() * 0.06;
  const targetGain = sample
    ? level * sampleGain[kind] * (0.96 + Math.random() * 0.08)
    : level * (kind === 'footstep' ? 0.1 : 1) * (0.94 + Math.random() * 0.1);
  output.gain.value = targetGain;
  source.connect(output).connect(effectsBus(context));
  source.start(startAt);
  source.stop(startAt + buffer.duration / source.playbackRate.value);
  source.onended = () => {
    source.disconnect();
    output.disconnect();
  };
}

// Court audio stays event-driven; no manual sound-check sequence is exported.
