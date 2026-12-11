import test from 'node:test';
import assert from 'node:assert/strict';
import { RepeatWrapping, ClampToEdgeWrapping, SRGBColorSpace, NoColorSpace, BackSide } from 'three/webgpu';
import { sphericalUVCPU, createSkyMaterial } from '../src/spherical.js';
import { createSpaceTextureSet, planetSurface } from '../src/space-textures.js';
import { disposeTextureSet } from '../src/textures.js';

test('object-space spherical coordinates map cardinal directions and ignore radius', () => {
  assert.deepEqual(sphericalUVCPU({ x: 1, y: 0, z: 0 }), { u: 0.5, v: 0.5 });
  assert.deepEqual(sphericalUVCPU({ x: 0, y: 0, z: 1 }), { u: 0.75, v: 0.5 });
  assert.deepEqual(sphericalUVCPU({ x: 0, y: 0, z: -1 }), { u: 0.25, v: 0.5 });
  assert.equal(sphericalUVCPU({ x: 0, y: 1, z: 0 }).v, 1);
  assert.equal(sphericalUVCPU({ x: 0, y: -1, z: 0 }).v, 0);
  assert.deepEqual(sphericalUVCPU({ x: 20, y: 0, z: 0 }), sphericalUVCPU({ x: 1, y: 0, z: 0 }));
});

test('longitude seam: u jumps by ~1 but the shifted copy u2 = fract(u + 0.5) is continuous', () => {
  const a = sphericalUVCPU({ x: -1, y: 0, z: -1e-6 });
  const b = sphericalUVCPU({ x: -1, y: 0, z: 1e-6 });
  assert.ok(Math.abs(b.u - a.u) > 0.99);
  const shift = u => (u + 0.5) % 1;
  assert.ok(Math.abs(shift(b.u) - shift(a.u)) < 1e-3);
});

test('planet atlas is periodic in longitude with uniform polar texels', () => {
  for (const v of [0, 0.1, 0.3, 0.5, 0.99, 1]) {
    const a = planetSurface(0, v), b = planetSurface(1, v);
    a.rgb.forEach((c, i) => assert.ok(Math.abs(c - b.rgb[i]) < 1e-9));
    assert.ok(Math.abs(a.roughness - b.roughness) < 1e-9);
  }
  for (const v of [0, 1]) {
    const a = planetSurface(0.1, v), b = planetSurface(0.7, v);
    a.rgb.forEach((c, i) => assert.ok(Math.abs(c - b.rgb[i]) < 1e-12));
    assert.ok(Math.abs(a.roughness - b.roughness) < 1e-12);
  }
});

test('space atlases have 2:1 dimensions, mipmaps, correct spaces and clamped poles', () => {
  const textures = createSpaceTextureSet(64, 128);
  for (const [name, t] of Object.entries(textures)) {
    assert.equal(t.image.width, t.image.height * 2);
    assert.equal(t.image.data.length, t.image.width * t.image.height * 4);
    assert.equal(t.colorSpace, name === 'planetRoughness' ? NoColorSpace : SRGBColorSpace);
    assert.equal(t.wrapS, RepeatWrapping); assert.equal(t.wrapT, ClampToEdgeWrapping);
    assert.equal(t.generateMipmaps, true);
  }
  const sky = createSkyMaterial(textures);
  assert.equal(sky.side, BackSide); assert.equal(sky.depthWrite, false);
  assert.equal(sky.map, textures.skyColor);
  disposeTextureSet(textures); sky.dispose();
});
