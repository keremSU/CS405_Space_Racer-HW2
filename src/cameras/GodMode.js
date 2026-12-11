import { add, sub, scale, copy, zero, cubicBezier, curveFromMotion } from './bezier.js';
import { FreeCamera, unit } from './FreeCamera.js';
import { CAMERA } from '../config.js';

// S4 God mode.  mode: 'off' → 'free' → 'returning' → 'off'
// G'ye basınca oyun durumu 'god' olur; game.update hiçbir şey yapmaz (dt = 0 gibi),
// ama render döngüsü çalışmaya devam eder. Oyun kamerasının son hali saklanır.
export class GodMode {
  constructor() { this.reset(); }

  reset() {
    this.mode = 'off';
    this.free = null;
    this.savedCamera = null;
    this.savedState = null;
  }

  get active() { return this.mode !== 'off'; }

  enter(game, cameraRig) {
    if (this.active || (game.state !== 'playing' && game.state !== 'paused')) return false;
    this.savedState = game.state;
    this.savedCamera = cameraRig.snapshot();
    this.free = new FreeCamera(this.savedCamera.position, this.savedCamera.target);
    this.position = copy(this.free.position);
    this.target = copy(this.free.target);
    this.mode = 'free';
    game.state = 'god';
    return true;
  }

  look(dx, dy) { if (this.mode === 'free') this.free.look(dx, dy); }
  stop() { if (this.free) this.free.stop(); }

  // Dönüş: açılış uçuşu gibi iki parçalı, C¹ kübik Bézier (göz ve bakış noktası için ayrı).
  //   Parça 1: şu anki konum → ara nokta.   Parça 2: ara nokta → saklanan oyun kamerası.
  //   Her parça curveFromMotion ile kurulur: P1 = P0 + v0·T/3,  P2 = P3 − v3·T/3.
  //   Ara noktadaki hız iki parçada aynı → eklem C¹.
  // Neden ara nokta? Oyuncu tam arkaya bakıyorsa tek eğride bakış noktası
  // kameranın içinden geçer ve lookAt bir anlığına takla atar. Ara bakış yönünü
  // iki yönün ortası (ya da tam terslerse yan taraf) seçerek bunu önleriz.
  beginReturn() {
    if (this.mode !== 'free') return false;
    const end = this.savedCamera;
    const half = CAMERA.godReturnDuration / 2;
    const startDir = unit(sub(this.target, this.position));
    const endDir = unit(sub(end.target, end.position));
    let midDir = add(startDir, endDir);
    if (Math.hypot(midDir.x, midDir.y, midDir.z) < 0.1) midDir = { x: -startDir.z, y: 0, z: startDir.x }; // tam ters: yana bak
    const midEye = scale(add(this.position, end.position), 0.5);
    const midTarget = add(midEye, scale(unit(midDir), this.free.lookDistance));
    const midVelocity = scale(sub(end.position, this.position), 1 / CAMERA.godReturnDuration);
    // Oyun duraklatılmışken girildiyse kamera durarak bitmeli.
    const resumes = this.savedState === 'playing';
    const endVelocity = resumes ? end.velocity : zero();
    const endTargetVelocity = resumes ? end.targetVelocity : zero();
    const v0 = this.free.velocity;
    this.eyeCurves = [curveFromMotion(this.position, v0, midEye, midVelocity, half),
      curveFromMotion(midEye, midVelocity, end.position, endVelocity, half)];
    this.targetCurves = [curveFromMotion(this.target, v0, midTarget, midVelocity, half),
      curveFromMotion(midTarget, midVelocity, end.target, endTargetVelocity, half)];
    this.returnTime = 0;
    this.mode = 'returning';
    return true;
  }

  update(dt, input, game) {
    if (!this.active || dt <= 0) return;
    if (this.mode === 'free') {
      this.free.update(dt, input);
      this.position = copy(this.free.position);
      this.target = copy(this.free.target);
      return;
    }
    // returning: t = geçen süre / parça süresi
    const half = CAMERA.godReturnDuration / 2;
    this.returnTime = Math.min(CAMERA.godReturnDuration, this.returnTime + dt);
    const segment = this.returnTime < half ? 0 : 1;
    const t = (this.returnTime - segment * half) / half;
    this.position = cubicBezier(this.eyeCurves[segment], t);
    this.target = cubicBezier(this.targetCurves[segment], t);
    if (this.returnTime >= CAMERA.godReturnDuration) {
      this.mode = 'off';
      game.state = this.savedState; // oyun kaldığı yerden devam eder
    }
  }
}
