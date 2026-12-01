import { ClampToEdgeWrapping } from 'three/webgpu';
import { makeTexture, rockHeight } from './textures.js';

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
  const ocean = [0.025, 0.15 + elevation * 0.12, 0.3 + elevation * 0.22];
  const ground = [0.22 + mountains * 0.35, 0.36 + mountains * 0.13, 0.13 + mountains * 0.3];
  const rgb = ocean.map((c, i) => mix(c, ground[i], land));
  for (let i = 0; i < 3; i++) {
    rgb[i] = mix(rgb[i], [0.82, 0.9, 0.95][i], ice);
    rgb[i] = mix(rgb[i], 0.92, clouds);
  }
  return { rgb, roughness: mix(mix(0.28, 0.86, land), 0.94, Math.max(ice, clouds)) };
}

function pixels(width, sample) {
  const height = width / 2;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    // v kutuplarda tam 0/1 olsun; RepeatWrapping yalnız boylamda kullanılacak.
    const rgb = sample(x / width, y / (height - 1));
    data.set([byte(rgb[0]), byte(rgb[1]), byte(rgb[2]), 255], (y * width + x) * 4);
  }
  return data;
}

export function createSpaceTextureSet(planetWidth = 1024, skyWidth = 2048) {
  for (const width of [planetWidth, skyWidth]) {
    if (!Number.isInteger(width) || width < 64 || width > 2048 || (width & (width - 1)) !== 0) throw new RangeError('Space atlas width must be a power of two from 64 to 2048');
  }
  const planetColor = makeTexture('planet-equirect-color', pixels(planetWidth, (u, v) => planetSurface(u, v).rgb), planetWidth, true, planetWidth / 2);
  const planetRoughness = makeTexture('planet-equirect-roughness', pixels(planetWidth, (u, v) => {
    const r = planetSurface(u, v).roughness; return [r, r, r];
  }), planetWidth, false, planetWidth / 2);
  const skyData = pixels(skyWidth, (u, v) => {
    const band = Math.exp(-(((v - 0.5 - 0.16 * Math.sin(u * TAU * 2)) / 0.16) ** 2));
    const nebula = smoothstep(0.3, 0.8, rockHeight(u * 2, v * 2)) * band;
    return [0.009 + nebula * 0.11, 0.018 + nebula * 0.1, 0.037 + nebula * 0.2];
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
