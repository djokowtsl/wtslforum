import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import type { BroadcastTimeOfDay } from './DmoBroadcastLighting';

/**
 * Broadcast realism for the 3D court:
 *  - environment (image-based) lighting, so skin, kit, court and seats pick up soft light and
 *    reflections from the sky and stadium instead of looking flat and plastic. The environment is
 *    generated in the browser (sky gradient outdoors, a lit room indoors): no image downloads.
 *  - post-processing: ambient occlusion (contact shadows in creases, under seats and around feet),
 *    a gentle bloom on floodlights and bright highlights, and a light broadcast colour grade.
 * Weaker devices and rebuilt-after-failure courts get a lighter version or none (see `quality`).
 */

type EnvPreset = { zenith: number; horizon: number; ground: number; sun: number; sunStrength: number; intensity: number };

const ENV_PRESETS: Record<BroadcastTimeOfDay, EnvPreset> = {
  day: { zenith: 0x5d86a8, horizon: 0xc9d4d6, ground: 0x4a5048, sun: 0xfff0d0, sunStrength: 6, intensity: 0.55 },
  evening: { zenith: 0x3c4f74, horizon: 0xe2a77a, ground: 0x3a3632, sun: 0xffb27a, sunStrength: 4, intensity: 0.45 },
  night: { zenith: 0x0c1420, horizon: 0x2b3444, ground: 0x1a1c1f, sun: 0xf2f4ff, sunStrength: 2.5, intensity: 0.32 },
};

/** How much of the old flat ambient light stays once environment light is on. */
export const HEMISPHERE_SCALE_WITH_ENVIRONMENT = 0.5;

function skyEnvironmentScene(preset: EnvPreset, sunDirection: THREE.Vector3) {
  const scene = new THREE.Scene();
  const geometry = new THREE.SphereGeometry(50, 48, 24);
  const colors: number[] = [];
  const zenith = new THREE.Color(preset.zenith);
  const horizon = new THREE.Color(preset.horizon);
  const ground = new THREE.Color(preset.ground);
  const position = geometry.getAttribute('position');
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) / 50;
    if (y >= 0) c.copy(horizon).lerp(zenith, Math.pow(y, 0.6));
    else c.copy(horizon).lerp(ground, Math.min(1, -y * 4));
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  // A bright disc where the sun or the main floodlight bank is: gives highlights their direction.
  const sun = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(preset.sun).multiplyScalar(preset.sunStrength) }));
  sun.position.copy(sunDirection).normalize().multiplyScalar(44);
  scene.add(sun);
  return scene;
}

export function createDmoEnvironmentLighting(scene: THREE.Scene, renderer: THREE.WebGLRenderer, indoor: boolean) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  let target: THREE.WebGLRenderTarget | null = null;
  let room: RoomEnvironment | null = null;

  const apply = (timeOfDay: BroadcastTimeOfDay, sunPosition: readonly [number, number, number]) => {
    const preset = ENV_PRESETS[timeOfDay];
    target?.dispose();
    if (indoor) {
      room ??= new RoomEnvironment();
      target = pmrem.fromScene(room, 0.04);
      scene.environmentIntensity = 0.38;
    } else {
      const envScene = skyEnvironmentScene(preset, new THREE.Vector3(...sunPosition));
      target = pmrem.fromScene(envScene, 0.035);
      envScene.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
      scene.environmentIntensity = preset.intensity;
    }
    scene.environment = target.texture;
  };

  const dispose = () => {
    if (scene.environment === target?.texture) scene.environment = null;
    target?.dispose();
    room?.dispose();
    pmrem.dispose();
  };
  return { apply, dispose };
}

/** A light broadcast grade: slightly richer colour and contrast, applied after tone mapping. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, saturation: { value: 1.08 }, contrast: { value: 1.05 }, vignette: { value: 0.18 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float saturation; uniform float contrast; uniform float vignette; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saturation);
      c.rgb = (c.rgb - 0.5) * contrast + 0.5;
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - vignette * dot(d, d) * 2.0;
      gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0), c.a);
    }`,
};

export type DmoPostQuality = 'full' | 'light' | 'off';

/**
 * full: ambient occlusion + bloom + grade (first build on a device that hasn't failed);
 * light: bloom + grade (after one graphics failure, or small screens); off: plain rendering.
 */
/**
 * Ambient occlusion only from solid surfaces. three's GTAO pass draws every
 * mesh into its depth pass as if opaque, so see-through effects (the ball
 * trail, its shadow, review marks) and cut-out hair cards were treated as
 * solid sheets and shaded black.
 */
function solidOnlyAo(pass: GTAOPass) {
  // three's typings lag its source: the method the pass calls is `_overrideVisibility`.
  const internal = pass as unknown as { _overrideVisibility?: () => void; _visibilityCache?: THREE.Object3D[] };
  const original = internal._overrideVisibility?.bind(pass);
  if (!original || !Array.isArray(internal._visibilityCache)) return pass;
  internal._overrideVisibility = () => {
    original();
    pass.scene.traverse((object) => {
      if (!object.visible || !(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      if (materials.some((m: THREE.Material) => m.transparent || !m.depthWrite || m.alphaTest > 0)) {
        object.visible = false;
        internal._visibilityCache!.push(object);
      }
    });
  };
  return pass;
}

export function chooseDmoPostQuality(graphicsFailures: number, widthPx: number, heightPx: number, pixelRatio: number): DmoPostQuality {
  if (graphicsFailures >= 2) return 'off';
  if (graphicsFailures === 1) return 'light';
  return widthPx * heightPx * pixelRatio * pixelRatio > 2_600_000 ? 'light' : 'full';
}

export function createDmoPostProcessing(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  quality: DmoPostQuality,
) {
  if (quality === 'off') return null;
  const size = renderer.getSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  let ao: GTAOPass | null = null;
  if (quality === 'full') {
    ao = solidOnlyAo(new GTAOPass(scene, camera, size.x, size.y));
    ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.2, thickness: 1, scale: 1, samples: 12 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    ao.blendIntensity = 0.85;
    composer.addPass(ao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.22, 0.55, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);

  return {
    quality,
    render: () => composer.render(),
    setSize: (width: number, height: number, pixelRatio: number) => {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      ao?.setSize(width * pixelRatio, height * pixelRatio);
    },
    /** Night matches get a little more floodlight glow. */
    setTimeOfDay: (timeOfDay: BroadcastTimeOfDay) => {
      bloom.strength = timeOfDay === 'night' ? 0.38 : timeOfDay === 'evening' ? 0.3 : 0.22;
    },
    dispose: () => { ao?.dispose(); bloom.dispose(); composer.dispose(); },
  };
}

/** three r186 dropped PCFSoftShadowMap; PCF with a blur radius gives the same soft edges. */
export function softenShadows(renderer: THREE.WebGLRenderer, light: THREE.DirectionalLight, highDetail: boolean) {
  renderer.shadowMap.type = THREE.PCFShadowMap;
  light.shadow.mapSize.set(highDetail ? 2048 : 1024, highDetail ? 2048 : 1024);
  light.shadow.radius = 3;
  light.shadow.blurSamples = 12;
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.02;
}
