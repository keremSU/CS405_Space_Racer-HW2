import { MeshStandardNodeMaterial, MeshBasicNodeMaterial, BackSide } from 'three/webgpu';
import { positionLocal, normalize, atan, asin, vec2, texture, dFdx, dFdy, fwidth, select } from 'three/tsl';

// T2: Gezegenin UV'si SphereGeometry'nin hazır uv'sinden DEĞİL, object-space
// konumdan hesaplanır. Object space olduğu için gezegen dönünce texture da onunla döner.
//   u = atan2(z, x) / 2π + 0.5   (boylam, 0..1)
//   v = asin(y) / π + 0.5        (enlem, 0..1)
export function sphericalUV(position = positionLocal) {
  const n = normalize(position);
  const u = atan(n.z, n.x).div(2 * Math.PI).add(0.5);
  const v = asin(n.y.clamp(-1, 1)).div(Math.PI).add(0.5);
  return vec2(u, v);
}

// Dikiş (seam) sorunu: u, 1'den 0'a atladığı çizgide komşu pikseller arası
// fark ≈ 1 olur. GPU bunu "bütün texture tek pikselde" sanıp en küçük mip'i
// seçer ve gezegende ince bir çizgi görünür.
// Çözüm: ikinci bir u2 = fract(u + 0.5) hesapla. u2'nin atlaması gezegenin
// öbür tarafındadır. Her pikselde hangisinin değişimi (fwidth) küçükse onun
// türevini mip seçimi için kullan. Örnekleme yine u ile yapılır.
export function sphericalSample(map, position = positionLocal) {
  const uv = sphericalUV(position);
  const u2 = uv.x.add(0.5).fract();
  const useU2 = fwidth(u2).lessThan(fwidth(uv.x));
  const dx = vec2(select(useU2, dFdx(u2), dFdx(uv.x)), dFdx(uv.y));
  const dy = vec2(select(useU2, dFdy(u2), dFdy(uv.x)), dFdy(uv.y));
  return texture(map, uv).grad(dx, dy);
}

export function createPlanetMaterial(textures) {
  const material = new MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
  material.colorNode = sphericalSample(textures.planetColor).rgb;
  material.roughnessNode = sphericalSample(textures.planetRoughness).g;
  return material;
}

// T3: içten (BackSide) çizilen, depth yazmayan gökyüzü küresi.
export function createSkyMaterial(textures) {
  return new MeshBasicNodeMaterial({ map: textures.skyColor, side: BackSide, depthWrite: false, toneMapped: false });
}

// Aynı formülün JavaScript hali; yalnız testlerde kullanılır.
export function sphericalUVCPU({ x, y, z }) {
  const length = Math.hypot(x, y, z);
  return { u: Math.atan2(z / length, x / length) / (2 * Math.PI) + 0.5, v: Math.asin(y / length) / Math.PI + 0.5 };
}
