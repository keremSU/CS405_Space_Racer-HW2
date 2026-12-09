import test from 'node:test';
import assert from 'node:assert/strict';
import { cubicBezier, cubicVelocity, curveFromMotion, BezierMotion, add, sub, scale } from '../src/cameras/bezier.js';
import { CameraRig, CAMERA, VIEWS, INTRO_EYE, INTRO_TARGET } from '../src/cameras/CameraRig.js';
import { SpaceGame } from '../src/game.js';
import { CONFIG } from '../src/config.js';

const p = (x = 0, y = 0, z = 0) => ({ x, y, z });
function near(a, b, tolerance = 1e-8) {
  for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(a[axis] - b[axis]) < tolerance, `${axis}: ${a[axis]} != ${b[axis]}`);
}
function following() { const rig = new CameraRig(p()); rig.beginIntro(p()); rig.update(rig.introDuration, p()); return rig; }

test('Bernstein endpoints, midpoint and velocity match geometry and finite differences', () => {
  const points = [p(), p(1, 2, 0), p(3, 2, 0), p(4, 0, 0)];
  near(cubicBezier(points, 0), points[0]); near(cubicBezier(points, 1), points[3]);
  near(cubicBezier(points, 0.5), p(2, 1.5, 0));
  const eps = 1e-6, duration = 2;
  const derivative = scale(sub(cubicBezier(points, 0.4 + eps), cubicBezier(points, 0.4 - eps)), 1 / (2 * eps * duration));
  near(cubicVelocity(points, 0.4, duration), derivative, 1e-6);
  near(cubicVelocity(points, 0, duration), p(1.5, 3, 0));
});

test('rebuilding a curve preserves current world position and velocity for any duration', () => {
  const motion = new BezierMotion(p(0, 6, 18));
  motion.retarget(p(10, 6, -40), p(2, 0, -50), 0.8); motion.advance(0.35);
  const position = { ...motion.position }, velocity = { ...motion.velocity };
  motion.retarget(p(-12, 1, -70), p(-3, 0, -40), 1.2);
  near(motion.position, position); near(motion.velocity, velocity);
  near(cubicVelocity(motion.points, 0, 1.2), velocity);
  motion.advance(1.2); near(motion.position, p(-12, 1, -70)); near(motion.velocity, p(-3, 0, -40));
  assert.throws(() => curveFromMotion(p(), p(), p(), p(), 0), RangeError);
});

test('both intro paths have C1 joints in seconds and stop exactly at chase pose', () => {
  for (const path of [INTRO_EYE, INTRO_TARGET]) {
    near(path[0][3], path[1][0]);
    near(cubicVelocity(path[0], 1, CAMERA.introSegmentDuration), cubicVelocity(path[1], 0, CAMERA.introSegmentDuration));
    near(cubicVelocity(path[0], 0, CAMERA.introSegmentDuration), p());
    near(cubicVelocity(path[1], 1, CAMERA.introSegmentDuration), p());
  }
  near(INTRO_EYE[1][3], VIEWS.chase.eye); near(INTRO_TARGET[1][3], VIEWS.chase.target);
});

test('intro advances by seconds, freezes with dt=0 and restarts from a clean pose', () => {
  const a = new CameraRig(p()), b = new CameraRig(p());
  assert.equal(a.toggleView(p()), false);
  a.beginIntro(p()); b.beginIntro(p());
  for (let i = 0; i < 96; i++) a.update(1 / 60, p());
  for (let i = 0; i < 240; i++) b.update(1 / 150, p());
  near(a.position, b.position); near(a.velocity, b.velocity);
  const paused = a.snapshot(); a.update(0, p()); assert.deepEqual(a.snapshot(), paused);
  assert.equal(a.toggleView(p()), false);
  a.update(1.6, p()); assert.equal(a.phase, 'follow'); near(a.position, VIEWS.chase.eye);
  a.beginIntro(p(5, 2, -100));
  assert.equal(a.introTime, 0); near(a.position, add(p(5, 2, -100), INTRO_EYE[0][0]));
  assert.equal(a.view, 'chase');
});

test('chase eye and target curves preserve velocity on every retarget during steering', () => {
  const rig = following();
  for (let i = 1; i <= 360; i++) {
    const t = i / 120;
    const previousEye = { ...rig.position }, previousEyeVelocity = { ...rig.velocity };
    const previousTargetVelocity = { ...rig.targetVelocity };
    const ship = p(8 * Math.sin(t * 2), 3 * Math.cos(t), -50 * t);
    rig.update(1 / 120, ship);
    near(rig.eyeMotion.points[0], previousEye);
    near(cubicVelocity(rig.eyeMotion.points, 0, CAMERA.responseDuration), previousEyeVelocity);
    near(cubicVelocity(rig.targetMotion.points, 0, CAMERA.responseDuration), previousTargetVelocity);
    assert.ok(Object.values(rig.position).every(Number.isFinite));
    assert.ok(rig.target.z < ship.z); assert.ok(rig.position.z > ship.z);
  }
});

test('view transition ends in moving ship local frame and cockpit follows rigidly', () => {
  const rig = following();
  let ship = p();
  rig.toggleView(ship);
  for (let i = 1; i <= 144; i++) { ship = p(i / 120 * 5, i / 120 * 2, -i / 120 * 50); rig.update(1 / 120, ship); }
  assert.equal(rig.phase, 'follow'); assert.equal(rig.view, 'cockpit');
  near(sub(rig.position, ship), VIEWS.cockpit.eye); near(sub(rig.target, ship), VIEWS.cockpit.target);
  ship = add(ship, p(0.1, 0.2, -0.5)); rig.update(1 / 120, ship);
  near(sub(rig.position, ship), VIEWS.cockpit.eye);
  rig.toggleView(ship);
  for (let i = 0; i < 144; i++) { ship = add(ship, p(0.02, 0, -50 / 120)); rig.update(1 / 120, ship); }
  assert.equal(rig.phase, 'follow'); assert.equal(rig.view, 'chase');
  near(sub(rig.position, ship), VIEWS.chase.eye);
});

test('reversing an unfinished transition preserves pose and starting world velocity', () => {
  const rig = following(); let ship = p(); rig.toggleView(ship);
  for (let i = 1; i <= 50; i++) { ship = p(i / 120 * 2, 0, -i / 120 * 50); rig.update(1 / 120, ship); }
  const before = rig.snapshot(); rig.toggleView(ship);
  near(rig.position, before.position); near(rig.velocity, before.velocity);
  const startWorldVelocity = add(cubicVelocity(rig.localEye.points, 0, CAMERA.transitionDuration), rig.shipVelocity);
  near(startWorldVelocity, before.velocity);
  const paused = rig.snapshot(); rig.update(0, ship); assert.deepEqual(rig.snapshot(), paused);
  assert.equal(rig.view, 'chase'); assert.equal(rig.transitionTime, 0);
});

test('application fixed-step clock gives matching flight and camera at 60 and 144 Hz', () => {
  function simulate(fps) {
    const game = new SpaceGame(); game.asteroids = []; game.start();
    const rig = new CameraRig(game.ship); rig.beginIntro(game.ship);
    let accumulator = 0;
    for (let frame = 0; frame < fps * 6; frame++) {
      accumulator += 1 / fps;
      while (accumulator >= CONFIG.fixedStep) {
        if (!rig.isIntro) game.update(CONFIG.fixedStep, { x: 0.25 });
        rig.update(CONFIG.fixedStep, game.ship); accumulator -= CONFIG.fixedStep;
      }
    }
    return { game, rig };
  }
  const a = simulate(60), b = simulate(144);
  near(a.game.ship, b.game.ship, 0.5); near(a.rig.position, b.rig.position, 0.5); near(a.rig.target, b.rig.target, 0.5);
  assert.ok(a.game.time > 2.7 && a.game.time < 2.9); // 6 saniyenin 3.2'si intro; yarış bu sırada ilerlemez.
});
