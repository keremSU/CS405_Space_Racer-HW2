import test from 'node:test';
import assert from 'node:assert/strict';
import { SRGBColorSpace, NoColorSpace, RepeatWrapping, LinearMipmapLinearFilter } from 'three/webgpu';
import { createTextureSet, disposeTextureSet, normalPixels, rockHeight } from '../src/textures.js';
import { createShip, createAsteroidMaterial } from '../src/scene.js';

test('color and data textures have distinct color spaces, mipmaps and periodic sampling', () => {
  const textures = createTextureSet(32);
  for (const [key, t] of Object.entries(textures)) {
    assert.equal(t.colorSpace, /Color|Emission/.test(key) ? SRGBColorSpace : NoColorSpace);
    assert.equal(t.generateMipmaps, true);
    assert.equal(t.minFilter, LinearMipmapLinearFilter);
    assert.equal(t.wrapS, RepeatWrapping); assert.equal(t.wrapT, RepeatWrapping);
    assert.equal(t.image.data.length, 32 * 32 * 4);
    const pixels = Array.from({ length: 32 * 32 }, (_, i) => t.image.data.slice(i * 4, i * 4 + 3).join(','));
    assert.ok(new Set(pixels).size > 1, `${key} should have a visible pattern`);
  }
  assert.throws(() => createTextureSet(63), RangeError);
  disposeTextureSet(textures);
});

test('rock height and its derivative continue across tile seams', () => {
  const eps = 1e-5;
  for (const t of [0.1, 0.35, 0.7, 0.99]) {
    assert.ok(Math.abs(rockHeight(0, t) - rockHeight(1, t)) < 1e-10);
    assert.ok(Math.abs(rockHeight(t, 0) - rockHeight(t, 1)) < 1e-10);
    const left = (rockHeight(0, t) - rockHeight(-eps, t)) / eps;
    const right = (rockHeight(eps, t) - rockHeight(0, t)) / eps;
    assert.ok(Math.abs(left - right) < 0.1);
  }
});

test('normal encoding preserves flat surfaces and produces unit normals from slopes', () => {
  const size = 32;
  const flat = normalPixels(new Float32Array(size * size).fill(0.5), size);
  assert.deepEqual([...flat.slice(0, 4)], [128, 128, 255, 255]);
  const heights = Float32Array.from({ length: size * size }, (_, i) => 0.5 + 0.4 * Math.sin(i % size / size * Math.PI * 2));
  const normals = normalPixels(heights, size);
  let hasSlope = false;
  for (let i = 0; i < normals.length; i += 4) {
    const n = [...normals.slice(i, i + 3)].map(b => b / 255 * 2 - 1);
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 0.015);
    assert.ok(n[2] > 0); hasSlope ||= Math.abs(n[0]) > 0.05;
  }
  assert.equal(hasSlope, true);
});

test('ship surfaces use UVs and shared maps; disposing asteroid material preserves shared maps', () => {
  const textures = createTextureSet(32);
  const ship = createShip(textures);
  ship.root.traverse(m => {
    if (!m.isMesh) return;
    const uv = m.geometry.getAttribute('uv');
    assert.equal(uv.count, m.geometry.getAttribute('position').count);
    assert.ok([...uv.array].every(Number.isFinite));
    assert.equal(m.material.map, m.name === 'animated-flame' ? textures.engineEmission : textures.shipColor);
    if (m.name !== 'animated-flame') {
      assert.equal(m.material.normalMap, textures.shipNormal);
      assert.equal(m.material.roughnessMap, textures.shipRoughness);
    }
  });
  const first = createAsteroidMaterial(textures, 0.2), second = createAsteroidMaterial(textures, 0.8);
  assert.equal(first.map, second.map); assert.equal(first.normalMap, second.normalMap);
  assert.notEqual(first.color.getHex(), second.color.getHex());
  let disposed = 0;
  Object.values(textures).forEach(t => t.addEventListener('dispose', () => disposed++));
  first.dispose(); assert.equal(disposed, 0);
  disposeTextureSet(textures); assert.equal(disposed, 7);
  second.dispose();
});

test('texture generation is deterministic and restart needs no downloaded assets', () => {
  const a = createTextureSet(32), b = createTextureSet(32);
  for (const key of Object.keys(a)) assert.deepEqual(a[key].image.data, b[key].image.data);
  disposeTextureSet(a); disposeTextureSet(b);
});
