import * as THREE from 'three';

/**
 * Realistic materials for the two players: kit fabric reads as sports fabric (jersey knit, polo piqué
 * or a shorts weave, with soft rumples and the sheen of polyester), skin gets fine pore relief and a soft sheen instead of a plastic
 * highlight. Textures are generated once in the browser and shared by both players.
 *
 * Applied at the end of dressing. Kit pieces are recognised by name ("native-tennis-*",
 * "native-polo-*"), skin by `material.userData.wtslSkin`.
 */

let poreNormal: THREE.Texture | null = null;

function normalFromHeight(size: number, height: (x: number, y: number) => number, strength: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx?.createImageData?.(size, size);
  if (!ctx || !img?.data) return null;
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height(x, y);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h[y * size + (x + 1) % size] - h[y * size + (x - 1 + size) % size]) * strength;
      const dy = (h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1), o = (y * size + x) * 4;
      img.data[o] = (-dx / len * 0.5 + 0.5) * 255;
      img.data[o + 1] = (dy / len * 0.5 + 0.5) * 255;
      img.data[o + 2] = (1 / len * 0.5 + 0.5) * 255;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export type FabricKind = 'jersey' | 'pique' | 'weave';

const FABRIC_KIND: Record<FabricKind, number> = { jersey: 0, pique: 1, weave: 2 };

/**
 * Fabric relief worked out in the shader from the garment's own rest-pose
 * surface (the kit shells have no UVs): jersey knit loops, polo piqué cells or
 * a fine shorts weave at true scale (a few millimetres), plus soft rumples.
 * The fine pattern fades out once it is smaller than a pixel, so it never
 * shimmers at broadcast distance; up close it reads as knitted fabric.
 */
export function applyFabricRelief(material: THREE.MeshStandardMaterial, kind: FabricKind, strength = 1) {
  material.userData.fabricKind = kind;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fabricKind = { value: FABRIC_KIND[kind] };
    shader.uniforms.fabricStrength = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFabricPos;\nvarying vec3 vFabricNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFabricPos = position;\nvFabricNormal = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vFabricPos;
varying vec3 vFabricNormal;
uniform float fabricKind;
uniform float fabricStrength;
float fabricHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float fabricNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fabricHash(i), fabricHash(i + vec3(1,0,0)), f.x), mix(fabricHash(i + vec3(0,1,0)), fabricHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(fabricHash(i + vec3(0,0,1)), fabricHash(i + vec3(1,0,1)), f.x), mix(fabricHash(i + vec3(0,1,1)), fabricHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fabricPattern(vec2 p) {
  if (fabricKind < 0.5) {
    // Jersey: columns of V-shaped loops, about 1.5 mm wide and 2 mm tall.
    vec2 c = p / vec2(0.0015, 0.002);
    float x = fract(c.x) - 0.5, y = fract(c.y);
    float leg = abs(abs(x) - (0.5 - y) * 0.42 - 0.1);
    return 1.0 - smoothstep(0.0, 0.22, leg);
  }
  if (fabricKind < 1.5) {
    // Piqué: a honeycomb of raised cells, about 3 mm.
    vec2 c = p / 0.003;
    c.x += 0.5 * mod(floor(c.y), 2.0);
    vec2 f = fract(c) - 0.5;
    return 1.0 - smoothstep(0.18, 0.5, length(f * vec2(1.0, 1.25)));
  }
  // Shorts: a fine twill.
  vec2 c = p / 0.0012;
  return 0.5 + 0.5 * sin((c.x + c.y) * 3.14159);
}
float fabricHeight() {
  vec3 w = pow(abs(normalize(vFabricNormal)), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-5);
  float pixel = length(fwidth(vFabricPos));
  float fine = (1.0 - smoothstep(0.0006, 0.0016, pixel));
  float knit = w.x * fabricPattern(vFabricPos.yz) + w.y * fabricPattern(vFabricPos.xz) + w.z * fabricPattern(vFabricPos.xy);
  float rumple = fabricNoise(vFabricPos * 22.0) * 0.6 + fabricNoise(vFabricPos * 55.0) * 0.4;
  return knit * fine * 0.35 + rumple * (1.0 - smoothstep(0.004, 0.02, pixel)) * 1.4;
}
vec3 fabricPerturb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 sx = normalize(dFdx(surfPos)), sy = normalize(dFdy(surfPos));
  vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float h = fabricHeight();
  normal = fabricPerturb(-vViewPosition, normal, vec2(dFdx(h), dFdy(h)) * fabricStrength, faceDirection);
}`);
  };
  material.customProgramCacheKey = () => `wtsl-fabric-${kind}`;
  material.needsUpdate = true;
}

/** Skin: fine pores and creases. */
function poreTexture() {
  if (poreNormal || typeof document === 'undefined') return poreNormal;
  let seed = 1234567;
  const random = () => ((seed = (seed * 1_664_525 + 1_013_904_223) >>> 0) / 0x1_0000_0000);
  const size = 256, field = new Float32Array(size * size);
  for (let i = 0; i < 900; i++) {               // pores
    const cx = random() * size, cy = random() * size, r = 0.8 + random() * 1.4;
    for (let y = Math.floor(cy - 3); y <= cy + 3; y++) for (let x = Math.floor(cx - 3); x <= cx + 3; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d < r * 2) field[((y + size) % size) * size + ((x + size) % size)] -= (1 - d / (r * 2)) * 0.6;
    }
  }
  poreNormal = normalFromHeight(size, (x, y) => field[y * size + x] + Math.sin((x + y * 0.3) * 0.21) * 0.02, 1.6);
  poreNormal?.repeat.set(9, 9);
  return poreNormal;
}

function toPhysical(material: THREE.MeshStandardMaterial) {
  const physical = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(physical, material);
  physical.userData = { ...material.userData };
  return physical;
}

function upgrade(mesh: THREE.Mesh, kind: 'fabric' | 'skin') {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const upgraded = materials.map((material) => {
    if (!(material instanceof THREE.MeshStandardMaterial) || material instanceof THREE.MeshPhysicalMaterial) return material;
    if (material.transparent) return material;
    const physical = toPhysical(material);
    if (kind === 'fabric') {
      const name = mesh.name;
      const fabric: FabricKind = /shorts|skirt/.test(name) ? 'weave'
        : name.startsWith('native-polo-') || mesh.userData.neckStyle === 'polo' ? 'pique' : 'jersey';
      applyFabricRelief(physical, fabric);
      physical.roughness = Math.max(physical.roughness, fabric === 'weave' ? 0.8 : 0.72);
      physical.sheen = fabric === 'weave' ? 0.35 : 0.55;   // polyester performance fabric
      physical.sheenRoughness = 0.5;
      physical.sheenColor = new THREE.Color(physical.vertexColors ? 0xffffff : physical.color).lerp(new THREE.Color(0xffffff), 0.35);
    } else {
      const pores = poreTexture();
      if (pores && !physical.normalMap) { physical.normalMap = pores; physical.normalScale.set(0.22, 0.22); }
      physical.roughness = 0.58;
      physical.specularIntensity = 0.45;           // skin reflects less than plastic
      physical.sheen = 0.3;                        // soft rim of fine hair and sweat
      physical.sheenRoughness = 0.75;
      physical.sheenColor = new THREE.Color(0xffd9c4);
    }
    material.dispose();
    return physical;
  });
  mesh.material = Array.isArray(mesh.material) ? upgraded : upgraded[0];
}

export function enhancePlayerMaterials(model: THREE.Object3D) {
  if (typeof document === 'undefined') return;
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const name = object.name ?? '';
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (materials.some((m) => (m as THREE.Material).userData?.wtslSkin)) upgrade(object, 'skin');
    else if (name.startsWith('native-tennis-') || name.startsWith('native-polo-')) upgrade(object, 'fabric');
  });
}
