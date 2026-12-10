import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Texture } from 'three/webgpu';
import { EXPLOSION_LIFETIME, PARTICLES_PER_EXPLOSION, sampleParticle } from '../src/particles.js';
import { ParticleView } from '../src/graphics/ParticleView.js';
import { applyEnvironment } from '../src/graphics/Environment.js';
import { createShip } from '../src/scene.js';
import { createTextureSet, disposeTextureSet } from '../src/textures.js';
import { SpaceGame } from '../src/game.js';

const explosion = age => ({ x: 4, y: 1, z: -100, age, radius: 2, laserHit: true });

test('particles spread in 3D with age and shrink/dim to zero at end of life', () => {
  const directions = new Set();
  for (let i = 0; i < PARTICLES_PER_EXPLOSION; i++) {
    const early = sampleParticle(explosion(0), i), later = sampleParticle(explosion(0.5), i);
    const radius = p => Math.hypot(p.x - 4, p.y - 1, p.z + 100);
    assert.ok(radius(later) > radius(early));
    assert.ok(later.size < early.size && later.red < early.red);
    assert.deepEqual(sampleParticle(explosion(0.5), i), later);
    directions.add([later.x, later.y, later.z].join(','));
    const ended = sampleParticle(explosion(EXPLOSION_LIFETIME), i);
    assert.equal(ended.size, 0); assert.equal(ended.red, 0);
    assert.ok(Object.values(later).every(Number.isFinite));
  }
  assert.equal(directions.size, PARTICLES_PER_EXPLOSION);
  assert.ok(sampleParticle(explosion(0.1), 0).y > 1);
  assert.ok(sampleParticle(explosion(0.1), PARTICLES_PER_EXPLOSION - 1).y < 1);
});

test('particle buffer is bounded, shared across frames and reset without new geometry', () => {
  const view = new ParticleView(new Scene());
  const matrices = view.mesh.instanceMatrix.array, colors = view.mesh.instanceColor.array;
  view.sync(Array.from({ length: 20 }, () => explosion(0.2)));
  assert.equal(view.mesh.count, PARTICLES_PER_EXPLOSION * 8);
  assert.equal(view.mesh.instanceMatrix.array, matrices); assert.equal(view.mesh.instanceColor.array, colors);
  assert.ok([...matrices].every(Number.isFinite)); assert.ok(colors[0] > 1, 'HDR fragment should be bright enough for bloom');
  view.sync([]); assert.equal(view.mesh.count, 0);
  view.sync([explosion(0.3)]); assert.equal(view.mesh.count, PARTICLES_PER_EXPLOSION);
  assert.equal(view.mesh.instanceMatrix.array, matrices);
});

test('pause and God mode freeze particle matrices; expiry and restart remove particles', () => {
  const game = new SpaceGame(); game.start(); game.destroy(game.asteroids[0], true);
  game.update(0.2);
  const view = new ParticleView(new Scene()); view.sync(game.flashes);
  const frozen = [...view.mesh.instanceMatrix.array];
  game.togglePause(); game.update(1); view.sync(game.flashes);
  assert.deepEqual([...view.mesh.instanceMatrix.array], frozen);
  game.state = 'god'; game.update(0); view.sync(game.flashes);
  assert.deepEqual([...view.mesh.instanceMatrix.array], frozen);
  game.state = 'playing'; game.update(EXPLOSION_LIFETIME); view.sync(game.flashes);
  assert.equal(game.flashes.length, 0); assert.equal(view.mesh.count, 0);
  game.destroy(game.asteroids[1], false); view.sync(game.flashes); assert.ok(view.mesh.count > 0);
  game.restart(); view.sync(game.flashes); assert.equal(view.mesh.count, 0);
});

test('environment attaches to ship surfaces and can be removed without changing geometry', () => {
  const textures = createTextureSet(32), ship = createShip(textures);
  const environment = new Texture(); applyEnvironment(ship.root, environment);
  ship.root.traverse(object => {
    if (!object.isMesh || object.name === 'animated-flame') return;
    assert.equal(object.material.envMap, environment); assert.ok(object.material.envMapIntensity > 0);
    assert.ok(object.geometry.getAttribute('uv'));
  });
  applyEnvironment(ship.root, null);
  ship.root.traverse(object => { if (object.isMesh) assert.equal(object.material.envMap, null); });
  disposeTextureSet(textures); environment.dispose();
});
