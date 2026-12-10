import { add, sub, scale, copy, zero, cubicBezier, cubicVelocity, BezierMotion } from './bezier.js';
import { CAMERA } from '../config.js';

export { CAMERA };
const p = (x, y, z) => ({ x, y, z });

// Kameranın gemiye göre (local frame) konumu ve baktığı nokta.
export const VIEWS = {
  chase: { eye: p(0, 6, 18), target: p(0, 0, -60) },
  cockpit: { eye: p(0, 0.85, -1.4), target: p(0, 0.85, -60) },
};

// S2a: İki parçalı açılış eğrisi (gemiye göre). C¹ koşulu: birinci parçanın
// P3 - P2 farkı = ikinci parçanın P1 - P0 farkı. Süreler eşit olduğu için hız da eşit.
export const INTRO_EYE = [
  [p(18, 9, 34), p(18, 9, 34), p(-12, 9, 26), p(-10, 8, 24)],
  [p(-10, 8, 24), p(-8, 7, 22), p(0, 6, 18), p(0, 6, 18)],
];
export const INTRO_TARGET = [
  [p(0, 0, -8), p(0, 0, -8), p(0, 0, -18), p(0, 0, -24)],
  [p(0, 0, -24), p(0, 0, -30), p(0, 0, -60), p(0, 0, -60)],
];

// Kamera durumları: 'ready' → 'intro' → 'follow' ⇄ 'transition'.
// Gemi dönmediği (yalnız ötelendiği) için local frame = gemi konumu + vektör.
export class CameraRig {
  constructor(ship) { this.reset(ship); }

  reset(ship) {
    this.phase = 'ready';
    this.view = 'chase';
    this.introTime = 0;
    this.transitionTime = 0;
    this.lastShip = copy(ship);
    this.shipVelocity = zero();
    this.position = add(ship, INTRO_EYE[0][0]);
    this.target = add(ship, INTRO_TARGET[0][0]);
    this.velocity = zero();
    this.targetVelocity = zero();
    this.eyeMotion = new BezierMotion(this.position);
    this.targetMotion = new BezierMotion(this.target);
    this.localEye = null;
    this.localTarget = null;
  }

  beginIntro(ship) { this.reset(ship); this.phase = 'intro'; }
  get isIntro() { return this.phase === 'intro'; }
  get introDuration() { return INTRO_EYE.length * CAMERA.introSegmentDuration; }

  toggleView(ship) {
    if (this.phase === 'ready' || this.isIntro) return false;
    this.view = this.view === 'chase' ? 'cockpit' : 'chase';
    // Uçuş devam ederken endpoint geminin local frame'inde kalır.
    // World hızından frame hızını çıkar; çizimde tekrar ekle.
    this.localEye = new BezierMotion(sub(this.position, ship), sub(this.velocity, this.shipVelocity));
    this.localTarget = new BezierMotion(sub(this.target, ship), sub(this.targetVelocity, this.shipVelocity));
    this.localEye.retarget(VIEWS[this.view].eye, zero(), CAMERA.transitionDuration);
    this.localTarget.retarget(VIEWS[this.view].target, zero(), CAMERA.transitionDuration);
    this.transitionTime = 0;
    this.phase = 'transition';
    return true;
  }

  update(dt, ship) {
    if (dt <= 0 || this.phase === 'ready') return;
    const shipVelocity = scale(sub(ship, this.lastShip), 1 / dt);
    this.lastShip = copy(ship);
    this.shipVelocity = shipVelocity;
    if (this.isIntro) {
      // Intro sırasında app oyun simülasyonunu durdurur; gemi sabittir.
      // t = geçen süre / süre (sabit adım değil, dt ile ilerler).
      this.introTime = Math.min(this.introDuration, this.introTime + dt);
      const segment = Math.min(INTRO_EYE.length - 1, Math.floor(this.introTime / CAMERA.introSegmentDuration));
      const t = (this.introTime - segment * CAMERA.introSegmentDuration) / CAMERA.introSegmentDuration;
      this.position = add(ship, cubicBezier(INTRO_EYE[segment], t));
      this.target = add(ship, cubicBezier(INTRO_TARGET[segment], t));
      this.velocity = cubicVelocity(INTRO_EYE[segment], t, CAMERA.introSegmentDuration);
      this.targetVelocity = cubicVelocity(INTRO_TARGET[segment], t, CAMERA.introSegmentDuration);
      if (this.introTime >= this.introDuration) {
        this.phase = 'follow';
        this.seedWorldMotions();
      }
      return;
    }
    if (this.phase === 'transition') {
      this.localEye.advance(dt); this.localTarget.advance(dt);
      this.transitionTime = this.localEye.elapsed;
      this.position = add(ship, this.localEye.position);
      this.target = add(ship, this.localTarget.position);
      this.velocity = add(shipVelocity, this.localEye.velocity);
      this.targetVelocity = add(shipVelocity, this.localTarget.velocity);
      if (this.transitionTime >= CAMERA.transitionDuration) {
        this.phase = 'follow';
        this.seedWorldMotions();
      }
      return;
    }
    if (this.view === 'cockpit') {
      this.position = add(ship, VIEWS.cockpit.eye);
      this.target = add(ship, VIEWS.cockpit.target);
      this.velocity = copy(shipVelocity);
      this.targetVelocity = copy(shipVelocity);
      return;
    }
    // Chase: göz ve bakış hedefi ayrı Bézier eğrilerinden izler.
    // Kısa ufuktaki gemi konumunu öngör; retarget hızları koruyarak yapılır.
    const duration = CAMERA.responseDuration;
    const predictedShip = add(ship, scale(shipVelocity, duration));
    this.eyeMotion.retarget(add(predictedShip, VIEWS.chase.eye), shipVelocity, duration);
    this.targetMotion.retarget(add(predictedShip, VIEWS.chase.target), shipVelocity, duration);
    this.eyeMotion.advance(dt); this.targetMotion.advance(dt);
    this.position = copy(this.eyeMotion.position);
    this.target = copy(this.targetMotion.position);
    this.velocity = copy(this.eyeMotion.velocity);
    this.targetVelocity = copy(this.targetMotion.velocity);
  }

  seedWorldMotions() {
    this.eyeMotion = new BezierMotion(this.position, this.velocity);
    this.targetMotion = new BezierMotion(this.target, this.targetVelocity);
  }

  // God mode'a girerken kameranın o anki hali saklanır.
  snapshot() {
    return { position: copy(this.position), target: copy(this.target),
      velocity: copy(this.velocity), targetVelocity: copy(this.targetVelocity) };
  }
}
