import { ClampToEdgeWrapping } from 'three/webgpu';
import { makeTexture, rockHeight } from './textures.js';
import { COLORS, rgb } from './config.js';

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const byte = x => Math.round(Math.max(0, Math.min(1, x)) * 255);

// Equirectangular atlas: u boylam, v güneyden kuzeye enlem.
// Boylam örnekleri periyodik; kutuplara yaklaşırken değişim söndürülür.
export function planetSurface(u, v) {
  const latitude = (v - 0.5) * Math.PI;
  const latitudeFade = Math.cos(latitude) ** 2;
  const warp = 0.1 * Math.sin(u * TAU * 3 + latitude * 2);
  const elevation = 0.65 * rockHeight(u, v) + 0.35 * rockHeight(u * 2 + warp, v * 2);
  const land = smoothstep(0.46, 0.54, elevation);
  const mountains = smoothstep(0.62, 0.76, elevation);
  const ice = smoothstep(0.77, 0.95, Math.abs(Math.sin(latitude)));
  const clouds = smoothstep(0.59, 0.76, rockHeight(u * 2 + 0.13, v * 3)) * latitudeFade * 0.7;
  // Renkler config.js'ten: okyanus → kara → dağ → buz → bulut sırasıyla karıştırılır.
  const ocean = rgb(COLORS.planetOcean).map(c => c * (0.75 + 0.5 * elevation));
  const landColor = rgb(COLORS.planetLand), mountainColor = rgb(COLORS.planetMountain), iceColor = rgb(COLORS.planetIce);
  const color = ocean.map((c, i) => {
    let x = mix(c, mix(landColor[i], mountainColor[i], mountains), land);
    x = mix(x, iceColor[i], ice);
    return mix(x, 0.92, clouds);
  });
  return { rgb: color, roughness: mix(mix(0.28, 0.86, land), 0.94, Math.max(ice, clouds)) };
}

function pixels(width, sample) {
  const height = width / 2;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    // v kutuplarda tam 0/1 olsun; RepeatWrapping yalnız boylamda kullanılacak.
    const c = sample(x / width, y / (height - 1));
    data.set([byte(c[0]), byte(c[1]), byte(c[2]), 255], (y * width + x) * 4);
  }
  return data;
}

export function createSpaceTextureSet(planetWidth = 1024, skyWidth = 2048) {
  const planetColor = makeTexture('planet-equirect-color', pixels(planetWidth, (u, v) => planetSurface(u, v).rgb), planetWidth, true, planetWidth / 2);
  const planetRoughness = makeTexture('planet-equirect-roughness', pixels(planetWidth, (u, v) => {
    const r = planetSurface(u, v).roughness; return [r, r, r];
  }), planetWidth, false, planetWidth / 2);
  const skyData = pixels(skyWidth, (u, v) => {
    const band = Math.exp(-(((v - 0.5 - 0.16 * Math.sin(u * TAU * 2)) / 0.16) ** 2));
    const nebula = smoothstep(0.3, 0.8, rockHeight(u * 2, v * 2)) * band;
    const neb = rgb(COLORS.nebula);
    return [0.009 + nebula * neb[0], 0.018 + nebula * neb[1], 0.037 + nebula * neb[2]];
  });
  // Sabit tohumla dağılmış yıldızlar: sin(enlem) uniform, kutuplarda yığılma yok.
  let seed = 40526;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 2200; i++) {
    const x = Math.floor(random() * skyWidth);
    const v = Math.asin(random() * 2 - 1) / Math.PI + 0.5;
    const y = Math.max(1, Math.min(skyWidth / 2 - 2, Math.floor(v * skyWidth / 2)));
    const brightness = 0.35 + random() * 0.65;
    const warmth = random();
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const index = ((y + dy) * skyWidth + (x + dx + skyWidth) % skyWidth) * 4;
      const weight = dx === 0 && dy === 0 ? 1 : 0.1;
      [0.76 + warmth * 0.24, 0.85, 1 - warmth * 0.18].forEach((c, channel) => {
        skyData[index + channel] = Math.max(skyData[index + channel], byte(c * brightness * weight));
      });
    }
  }
  const skyColor = makeTexture('sky-equirect-color', skyData, skyWidth, true, skyWidth / 2);
  for (const t of [planetColor, planetRoughness, skyColor]) t.wrapT = ClampToEdgeWrapping;
  return { planetColor, planetRoughness, skyColor };
}
