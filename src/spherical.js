import { MeshStandardNodeMaterial, MeshBasicNodeMaterial, BackSide } from 'three/webgpu';
import { positionLocal, normalize, atan, asin, vec2, texture, dFdx, dFdy } from 'three/tsl';

// UV, sphere geometry'nin hazır uv attribute'undan değil object-space konumdan.
export function sphericalUV(position = positionLocal) {
  const n = normalize(position);
  return { n, uv: vec2(atan(n.z, n.x).div(2 * Math.PI).add(0.5), asin(n.y.clamp(-1, 1)).div(Math.PI).add(0.5)) };
}

export function sphericalSample(map, position = positionLocal) {
  const { n, uv } = sphericalUV(position);
  // atan2'nin -π/+π dikişinde UV türevi sıçrar. UV'yi türevlemek yerine
  // düzgün yön vektörünün türevinden analitik du/dv hesapla ve sampleGrad kullan.
  const longitudeDenominator = n.x.mul(n.x).add(n.z.mul(n.z)).max(1e-6).mul(2 * Math.PI);
  const latitudeDenominator = n.y.mul(n.y).oneMinus().max(1e-6).sqrt().mul(Math.PI);
  const gradient = dn => vec2(n.x.mul(dn.z).sub(n.z.mul(dn.x)).div(longitudeDenominator), dn.y.div(latitudeDenominator));
  return texture(map, uv).grad(gradient(dFdx(n)), gradient(dFdy(n)));
}

export function createPlanetMaterial(textures) {
  const material = new MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
  material.colorNode = sphericalSample(textures.planetColor).rgb;
  material.roughnessNode = sphericalSample(textures.planetRoughness).g;
  material.name = 'planet-object-space-spherical';
  return material;
}

export function createSkyMaterial(textures) {
  return new MeshBasicNodeMaterial({ name: 'sky-atlas', map: textures.skyColor,
    side: BackSide, depthWrite: false, toneMapped: false });
}

// CPU karşılığı yalnız matematik testleri/öğrenme için; çizimde TSL işlevi çalışır.
export function sphericalUVCPU({ x, y, z }) {
  const length = Math.hypot(x, y, z);
  if (length === 0) throw new RangeError('Spherical mapping requires a nonzero position');
  return { u: Math.atan2(z, x) / (2 * Math.PI) + 0.5,
    v: Math.asin(Math.max(-1, Math.min(1, y / length))) / Math.PI + 0.5 };
}

export function sphericalGradientCPU(n, dn) {
  return { u: (n.x * dn.z - n.z * dn.x) / (2 * Math.PI * Math.max(1e-6, n.x * n.x + n.z * n.z)),
    v: dn.y / (Math.PI * Math.sqrt(Math.max(1e-6, 1 - n.y * n.y))) };
}
