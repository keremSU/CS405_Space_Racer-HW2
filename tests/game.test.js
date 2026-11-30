import test from 'node:test';
import assert from 'node:assert/strict';
import { SpaceGame } from '../src/game.js';
import { CONFIG as C } from '../src/config.js';
import { segmentSphere, spheresOverlap, movingSpheres } from '../src/collision.js';
import { createShip } from '../src/scene.js';
import { Vector3 } from 'three/webgpu';

const v = (x, y, z) => ({ x, y, z });
test('ship collision sphere encloses solid model, with a hierarchy at least three levels deep', () => {
  const ship = createShip();
  ship.root.updateMatrixWorld(true);
  let maxRadius = 0, maxDepth = 0;
  ship.root.traverse(object => {
    let depth = 0;
    for (let p = object.parent; p && p !== ship.root; p = p.parent) depth++;
    maxDepth = Math.max(maxDepth, depth);
    if (!object.isMesh || object.name === 'animated-flame') return;
    const positions = object.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      maxRadius = Math.max(maxRadius, new Vector3().fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld).length());
    }
  });
  assert.ok(maxDepth >= 2); // root dahil en az 3 seviye
  assert.ok(maxRadius <= C.shipRadius, `model radius ${maxRadius} exceeds collision radius ${C.shipRadius}`);
});
function running() { const g = new SpaceGame(); g.start(); return g; }
function rock(g, z = -10, x = 0) {
  const a = g.asteroids[0];
  Object.assign(a, { x, baseX: x, y: 0, z, radius: 2, drift: 0, active: true });
  return a;
}
function advance(g, seconds, input = {}, fps = 120) {
  for (let i = 0; i < Math.round(seconds * fps); i++) g.update(1 / fps, input);
}

test('segment collision catches tunnelling, tangency, inside and zero-length cases', () => {
  assert.equal(segmentSphere(v(0, 0, 0), v(0, 0, -20), v(0, 0, -10), 2), 0.4);
  assert.equal(segmentSphere(v(-2, 1, 0), v(2, 1, 0), v(0, 0, 0), 1), 0.5);
  assert.equal(segmentSphere(v(0, 0, 0), v(0, 0, 0), v(0, 0, 0), 1), 0);
  assert.equal(segmentSphere(v(3, 0, 0), v(3, 0, 0), v(0, 0, 0), 1), null);
  assert.equal(segmentSphere(v(0, 3, 0), v(0, 3, -20), v(0, 0, -10), 2), null);
  assert.equal(segmentSphere(v(0, 0, 0), v(0, 0, 20), v(0, 0, -10), 2), null);
});
test('sphere and relative-motion tests use combined radii', () => {
  assert.equal(spheresOverlap(v(0, 0, 0), 1, v(1.9, 0, 0), 1), true);
  assert.equal(spheresOverlap(v(0, 0, 0), 1, v(2.1, 0, 0), 1), false);
  assert.notEqual(movingSpheres(v(-10, 0, 0), v(10, 0, 0), 1, v(10, 0, 0), v(-10, 0, 0), 1), null);
});
test('60 seeded asteroids vary and include drifting objects', () => {
  const g = new SpaceGame();
  assert.equal(g.asteroids.length, 60);
  assert.equal(new Set(g.asteroids.map(a => a.radius)).size, 60);
  assert.ok(g.asteroids.some(a => a.drift > 0));
  assert.deepEqual(g.asteroids, new SpaceGame().asteroids);
});
test('start and paused states freeze ALL simulation data', () => {
  const g = new SpaceGame();
  const beforeStart = JSON.stringify(g);
  g.update(1, { fire: true });
  assert.equal(JSON.stringify(g), beforeStart);
  g.start(); g.update(0.5, { fire: true }); g.togglePause();
  const paused = JSON.stringify(g);
  advance(g, 3, { x: 1, fire: true });
  assert.equal(JSON.stringify(g), paused);
  g.togglePause(); g.update(0.1);
  assert.equal(g.state, 'playing');
  assert.ok(g.time > 0.5);
});
test('speed stays above zero and below maximum; steering stays in corridor', () => {
  const g = running(); g.asteroids = [];
  advance(g, 5, { throttle: -1, x: 1, y: -1 });
  assert.equal(g.speed, C.minSpeed);
  assert.equal(g.ship.x, C.boundsX); assert.equal(g.ship.y, -C.boundsY);
  advance(g, 5, { throttle: 1 });
  assert.equal(g.speed, C.maxSpeed); assert.ok(g.ship.z < 0);
});
test('movement and drift agree at 60 and 144 Hz', () => {
  const a = running(), b = running();
  // Kaza etkisini bu testten ayır; aynı hareketli asteroidleri uzakta tut.
  a.asteroids.forEach(r => r.z -= 1000); b.asteroids.forEach(r => r.z -= 1000);
  advance(a, 1, { x: 0.3, y: -0.2 }, 60);
  advance(b, 1, { x: 0.3, y: -0.2 }, 144);
  for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(a.ship[axis] - b.ship[axis]) < 1e-8);
  assert.ok(Math.abs(a.asteroids[3].x - b.asteroids[3].x) < 1e-8);
});
test('a fast bolt scores once and destroys only the nearest asteroid', () => {
  const g = running(); const first = rock(g, -12);
  const farther = { ...first, id: 999, z: -18, previous: v(0, 0, -18) };
  g.asteroids = [farther, first];
  g.bolts = [{ ...v(0, 0, -3), age: 0, id: 0 }];
  g.update(0.1);
  assert.equal(first.active, false); assert.equal(farther.active, true);
  assert.equal(g.score, 1); assert.equal(g.lives, 3);
  assert.equal(g.bolts.length, 0); assert.equal(g.flashes.length, 1);
  g.update(0.01); assert.equal(g.score, 1);
});
test('held fire has a limited rate and expired bolts are removed', () => {
  const g = running(); g.asteroids = [];
  advance(g, 1, { fire: true });
  assert.ok(g.nextBoltId >= 4 && g.nextBoltId <= 5);
  advance(g, 4); assert.equal(g.bolts.length, 0);
});
test('one cluster costs one life; invulnerability expires after two seconds', () => {
  const g = running(); const a = rock(g, -3);
  const b = { ...a, id: 100, previous: { ...a } };
  g.asteroids = [a, b];
  g.update(1 / 120);
  assert.equal(g.lives, 2); assert.equal(g.score, 0);
  assert.equal(a.active, false); assert.equal(b.active, true);
  assert.equal(g.invulnerable, 2);
  advance(g, 1.9); assert.equal(g.lives, 2);
  advance(g, 0.2); assert.equal(g.invulnerable, 0);
  rock(g, g.ship.z - 3); g.update(1 / 120);
  assert.equal(g.lives, 1);
});
test('zero lives gives game over; terminal state freezes; restart resets everything', () => {
  const g = running(); g.asteroids = [rock(g, -3)]; g.lives = 1;
  g.update(1 / 120);
  assert.equal(g.state, 'gameover'); assert.equal(g.lives, 0);
  const snapshot = JSON.stringify(g); g.update(1); assert.equal(JSON.stringify(g), snapshot);
  g.restart();
  assert.equal(g.state, 'playing'); assert.equal(g.lives, 3); assert.equal(g.score, 0);
  assert.equal(g.time, 0); assert.equal(g.ship.z, 0); assert.equal(g.bolts.length, 0);
  assert.equal(g.flashes.length, 0); assert.equal(g.asteroids.length, 60);
});
test('planet entry wins; an unobstructed full run takes 60–180 seconds at both speed limits', () => {
  for (const speed of [C.minSpeed, C.initialSpeed, C.maxSpeed]) {
    const g = running(); g.asteroids = []; g.speed = speed;
    while (g.state === 'playing' && g.time < 181) g.update(1 / 120);
    assert.equal(g.state, 'win'); assert.ok(g.time >= 60 && g.time <= 180);
    assert.ok(g.distance <= C.winRadius); assert.equal(g.lives, 3);
    const before = JSON.stringify(g); g.update(1); assert.equal(JSON.stringify(g), before);
  }
});
