import {
  DataTexture, RGBAFormat, UnsignedByteType, SRGBColorSpace, NoColorSpace,
  RepeatWrapping, LinearFilter, LinearMipmapLinearFilter,
} from 'three/webgpu';

const clamp = x => Math.max(0, Math.min(1, x));
const byte = x => Math.round(clamp(x) * 255);
const smooth = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
const wrap = (x, period) => ((x % period) + period) % period;

// Periyodik value noise: tile sınırında aynı yükseklik ve eğimle devam eder.
function noise(u, v, cells) {
  const x = u * cells, y = v * cells;
  const ix = Math.floor(x), iy = Math.floor(y);
  const hash = (a, b) => {
    const n = Math.imul(wrap(a, cells) + 19, 374761393) ^ Math.imul(wrap(b, cells) + 73, 668265263);
    return ((Math.imul(n ^ (n >>> 13), 1274126177) >>> 0) / 4294967295);
  };
  return mix(mix(hash(ix, iy), hash(ix + 1, iy), smooth(x - ix)),
    mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), smooth(x - ix)), smooth(y - iy));
}

export function rockHeight(u, v) {
  return 0.55 * noise(u, v, 4) + 0.3 * noise(u, v, 12) + 0.15 * noise(u, v, 32);
}

function rgba(size, sample) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const value = sample(x / size, y / size, x, y);
    const index = (y * size + x) * 4;
    data.set([byte(value[0]), byte(value[1]), byte(value[2]), 255], index);
  }
  return data;
}

export function makeTexture(name, data, width, isColor, height = width) {
  const texture = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  texture.name = name;
  // Renkler sRGB kodlu; normal/roughness sayıları gamma dönüşümü almaz.
  texture.colorSpace = isColor ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  // DataTexture varsayılan olarak mipmap üretmez; açıkça etkinleştiriyoruz.
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Height'tan tangent-space normal: N = normalize(-dh/du, -dh/dv, 1).
// Kenar örnekleri wrap edilir; sol kenar sağ komşusunu karşı taraftan alır.
export function normalPixels(heights, size, strength = 0.05) {
  const at = (x, y) => heights[wrap(y, size) * size + wrap(x, size)];
  return rgba(size, (_u, _v, x, y) => {
    const nx = -(at(x + 1, y) - at(x - 1, y)) * size * 0.5 * strength;
    const ny = -(at(x, y + 1) - at(x, y - 1)) * size * 0.5 * strength;
    const length = Math.hypot(nx, ny, 1);
    return [nx / length * 0.5 + 0.5, ny / length * 0.5 + 0.5, 0.5 / length + 0.5];
  });
}

export function createTextureSet(size = 256) {
  if (!Number.isInteger(size) || size < 32 || size > 1024 || (size & (size - 1)) !== 0) throw new RangeError('Texture size must be a power of two from 32 to 1024');
  const panels = new Float32Array(size * size);
  const rock = new Float32Array(size * size);
  const panel = (u, v) => {
    const x = wrap(u * 4, 1), y = wrap(v * 4, 1);
    const seam = Math.min(x, 1 - x, y, 1 - y);
    return smooth(clamp(seam / 0.06));
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    panels[y * size + x] = panel(x / size, y / size);
    rock[y * size + x] = rockHeight(x / size, y / size);
  }
  const textures = {
    shipColor: makeTexture('ship-panel-color', rgba(size, (u, v, x, y) => {
      const h = panels[y * size + x];
      const stripe = wrap(u * 4, 1) > 0.73 && wrap(u * 4, 1) < 0.85;
      const shade = 0.62 + 0.08 * noise(u, v, 32);
      return stripe ? [0.85 * h, 0.38 * h, 0.12 * h] : [shade * h, (shade + 0.05) * h, (shade + 0.1) * h];
    }), size, true),
    shipNormal: makeTexture('ship-panel-normal', normalPixels(panels, size, 0.012), size, false),
    shipRoughness: makeTexture('ship-panel-roughness', rgba(size, (_u, _v, x, y) => {
      const r = 0.85 - panels[y * size + x] * 0.48;
      return [r, r, r];
    }), size, false),
    rockColor: makeTexture('asteroid-color', rgba(size, (_u, _v, x, y) => {
      const h = rock[y * size + x];
      return [0.23 + h * 0.6, 0.2 + h * 0.54, 0.17 + h * 0.47];
    }), size, true),
    rockNormal: makeTexture('asteroid-normal', normalPixels(rock, size, 0.14), size, false),
    rockRoughness: makeTexture('asteroid-roughness', rgba(size, (_u, _v, x, y) => {
      const r = 0.72 + rock[y * size + x] * 0.27;
      return [r, r, r];
    }), size, false),
    engineEmission: makeTexture('engine-emission', rgba(size, (u, v) => {
      // Koyu ızgara ile parlak hücreler; sabit emissive renkten farklıdır.
      const intensity = (0.15 + 0.85 * panel(u, v)) * (0.65 + 0.35 * Math.sin(v * Math.PI) ** 2);
      return [0.12 * intensity, 0.8 * intensity, intensity];
    }), size, true),
  };
  return textures;
}

// Bir SceneView boyunca tek set paylaşılır; R tuşu yeni texture üretmez.
export function disposeTextureSet(textures) {
  Object.values(textures).forEach(texture => texture.dispose());
}
