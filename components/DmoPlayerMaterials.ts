import * as THREE from 'three';

/**
 * Realistic materials for the two players: kit fabric reads as woven sports fabric (fine knit relief
 * and the soft sheen of polyester), skin gets fine pore relief and a soft sheen instead of a plastic
 * highlight. Textures are generated once in the browser and shared by both players.
 *
 * Applied at the end of dressing. Kit pieces are recognised by name ("native-tennis-*",
 * "native-polo-*"), skin by `material.userData.wtslSkin`.
 */

let knitNormal: THREE.Texture | null = null;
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

/** Jersey knit: rows of small interlocking loops. */
function knitTexture() {
  if (knitNormal || typeof document === 'undefined') return knitNormal;
  knitNormal = normalFromHeight(128, (x, y) => {
    const row = Math.floor(y / 8), offset = row % 2 ? 4 : 0;
    const lx = ((x + offset) % 8) / 8 - 0.5, ly = (y % 8) / 8 - 0.5;
    return Math.max(0, 1 - Math.hypot(lx * 1.6, ly * 2.2) * 2) * 0.8 + ((x * 7 + y * 13) % 17) / 17 * 0.08;
  }, 2.2);
  knitNormal?.repeat.set(26, 26);
  return knitNormal;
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
      const knit = knitTexture();
      if (knit && !physical.normalMap) { physical.normalMap = knit; physical.normalScale.set(0.35, 0.35); }
      physical.roughness = Math.max(physical.roughness, 0.72);
      physical.sheen = 0.55;                       // polyester performance fabric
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
