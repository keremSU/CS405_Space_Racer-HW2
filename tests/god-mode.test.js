import test from 'node:test';
import assert from 'node:assert/strict';
import { FreeCamera } from '../src/cameras/FreeCamera.js';
import { GodMode } from '../src/cameras/GodMode.js';
import { CameraRig } from '../src/cameras/CameraRig.js';
import { CAMERA } from '../src/config.js';
import { SpaceGame } from '../src/game.js';
import { sub, cubicVelocity } from '../src/cameras/bezier.js';

const RETURN_DURATION = CAMERA.godReturnDuration;
const p = (x = 0, y = 0, z = 0) => ({ x, y, z });
const length = v => Math.hypot(v.x, v.y, v.z);
function near(a, b, tolerance = 1e-8) {
  for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(a[axis] - b[axis]) < tolerance, `${axis}: ${a[axis]} != ${b[axis]}`);
}
function setup() {
  const game = new SpaceGame(); game.start();
  const rig = new CameraRig(game.ship); rig.beginIntro(game.ship); rig.update(rig.introDuration, game.ship);
  for (let i = 0; i < 24; i++) { game.update(1 / 120, { fire: true }); rig.update(1 / 120, game.ship); }
  return { game, rig, god: new GodMode() };
}
const simulation = game => JSON.stringify({ ...game, state: undefined });

test('free camera moves in view direction, uses Q/E vertically and caps diagonal speed', () => {
  const camera = new FreeCamera(p(), p(0, 0, -10));
  camera.update(1, { forward: 1 }); near(camera.position, p(0, 0, -40));
  camera.update(1, { right: 1 }); near(camera.position, p(40, 0, -40));
  camera.update(1, { up: 1 }); near(camera.position, p(40, 40, -40));
  camera.update(1, { up: -1 }); near(camera.position, p(40, 0, -40));
  const before = { ...camera.position }; camera.update(1, { forward: 1, right: 1, up: 1 });
  assert.ok(Math.abs(length(sub(camera.position, before)) - CAMERA.freeSpeed) < 1e-8);
  const fastStart = { ...camera.position }; camera.update(1, { forward: 1, fast: true });
  assert.ok(Math.abs(length(sub(camera.position, fastStart)) - CAMERA.freeFastSpeed) < 1e-8);
});

test('mouse yaw/pitch changes direction, clamps poles, and movement is dt based', () => {
  const a = new FreeCamera(p(), p(0, 0, -10));
  a.look(Math.PI / 2 / CAMERA.mouseSensitivity, 0); a.update(1, { forward: 1 });
  near(a.position, p(40, 0, 0));
  a.look(0, -1e6); assert.ok(a.pitch < Math.PI / 2);
  a.look(0, 2e6); assert.ok(a.pitch > -Math.PI / 2);
  const b = new FreeCamera(p(), p(0, 0, -10)), c = new FreeCamera(p(), p(0, 0, -10));
  for (let i = 0; i < 60; i++) b.update(1 / 60, { forward: 1, right: 1 });
  for (let i = 0; i < 144; i++) c.update(1 / 144, { forward: 1, right: 1 });
  near(b.position, c.position); near(b.target, c.target);
  b.stop(); near(b.velocity, p());
});

test('God mode freezes all simulation data and the original game camera', () => {
  const { game, rig, god } = setup();
  game.invulnerable = 1.5;
  game.destroy(game.asteroids[2], true); // Dondurulacak bir flaş ve skor da mevcut.
  const before = simulation(game), cameraBefore = rig.snapshot();
  assert.equal(god.enter(game, rig), true); assert.equal(game.state, 'god');
  for (let i = 0; i < 240; i++) {
    game.update(0, { fire: true, x: 1 });
    god.update(1 / 120, { forward: 1, up: 1 }, game);
  }
  assert.equal(simulation(game), before); assert.deepEqual(rig.snapshot(), cameraBefore);
  assert.ok(length(sub(god.position, cameraBefore.position)) > 50);
  god.beginReturn(); god.update(0.5, {}, game);
  assert.equal(game.state, 'god'); assert.equal(simulation(game), before);
});

test('two-piece return is C1 at the joint and ends on the saved pose before resuming', () => {
  const { game, rig, god } = setup();
  god.enter(game, rig); god.update(0.5, { right: 1, fast: true }, game);
  const saved = rig.snapshot(), freeVelocity = { ...god.free.velocity };
  god.beginReturn();
  const half = RETURN_DURATION / 2;
  near(cubicVelocity(god.eyeCurves[0], 0, half), freeVelocity);
  near(cubicVelocity(god.eyeCurves[0], 1, half), cubicVelocity(god.eyeCurves[1], 0, half));
  near(cubicVelocity(god.targetCurves[0], 1, half), cubicVelocity(god.targetCurves[1], 0, half));
  near(cubicVelocity(god.eyeCurves[1], 1, half), saved.velocity);
  god.update(half, {}, game);
  assert.equal(game.state, 'god');
  const beforeFinal = simulation(game);
  god.update(half, {}, game);
  assert.equal(god.mode, 'off'); assert.equal(game.state, 'playing');
  near(god.position, saved.position); near(god.target, saved.target);
  assert.equal(simulation(game), beforeFinal);
  assert.deepEqual(rig.snapshot(), saved);
});

test('looking backward does not collapse the look direction during return', () => {
  const { game, rig, god } = setup(); god.enter(game, rig);
  god.look(Math.PI / CAMERA.mouseSensitivity, 2 * god.free.pitch / CAMERA.mouseSensitivity);
  god.update(1 / 120, {}, game); god.beginReturn();
  for (let i = 0; i < 170; i++) {
    god.update(1 / 120, {}, game);
    assert.ok(length(sub(god.target, god.position)) > 5);
    assert.ok(Object.values(god.position).every(Number.isFinite));
  }
  assert.equal(god.active, false);
});

test('God mode from pause returns to pause; invalid entry, repeat return and reset are safe', () => {
  const { game, rig, god } = setup(); game.togglePause();
  god.enter(game, rig); assert.equal(god.savedState, 'paused');
  assert.equal(god.enter(game, rig), false);
  god.beginReturn(); assert.equal(god.beginReturn(), false);
  god.update(RETURN_DURATION + 0.1, {}, game);
  assert.equal(game.state, 'paused'); near(cubicVelocity(god.eyeCurves[1], 1, RETURN_DURATION / 2), p());
  god.enter(game, rig); god.reset(); game.restart(); rig.beginIntro(game.ship);
  assert.equal(god.active, false); assert.equal(game.state, 'playing'); assert.equal(rig.introTime, 0);
  for (const state of ['start', 'win', 'gameover']) {
    game.state = state; assert.equal(god.enter(game, rig), false);
  }
});

test('intro, cockpit and unfinished transitions resume from their frozen camera state', () => {
  for (const phase of ['intro', 'transition', 'cockpit']) {
    const { game, rig, god } = setup();
    if (phase === 'intro') { game.restart(); rig.beginIntro(game.ship); rig.update(0.8, game.ship); }
    else { rig.toggleView(game.ship); rig.update(phase === 'cockpit' ? CAMERA.transitionDuration : 0.3, game.ship); }
    const saved = rig.snapshot();
    god.enter(game, rig); god.update(0.2, { right: 1 }, game); god.beginReturn();
    god.update(RETURN_DURATION, {}, game);
    assert.deepEqual(rig.snapshot(), saved); assert.equal(game.state, 'playing');
    rig.update(1 / 120, game.ship);
    assert.ok(length(sub(rig.position, saved.position)) < 1);
  }
});

test('return duration and final pose agree at 60 and 144 Hz', () => {
  const snapshots = [];
  for (const fps of [60, 144]) {
    const { game, rig, god } = setup(); god.enter(game, rig);
    god.update(0.4, { right: 1 }, game); god.beginReturn();
    let time = 0;
    while (god.active && time < 2) { god.update(1 / fps, {}, game); time += 1 / fps; }
    assert.ok(Math.abs(time - RETURN_DURATION) < 1 / fps + 1e-9);
    snapshots.push({ position: god.position, target: god.target });
  }
  near(snapshots[0].position, snapshots[1].position); near(snapshots[0].target, snapshots[1].target);
});
