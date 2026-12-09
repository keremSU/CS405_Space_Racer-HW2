import { add, sub, scale, copy, zero, BezierMotion } from './bezier.js';
import { FreeCamera, unit } from './FreeCamera.js';

export const RETURN_DURATION = 1.4;

// Oyun kamerası God mode boyunca olduğu yerde saklanır. Ayrı kamera serbestçe
// hareket eder; dönüş tamamlanana kadar oyun saati açılmaz.
export class GodMode {
  constructor() { this.reset(); }

  reset() {
    this.mode = 'off';
    this.free = null;
    this.savedCamera = null;
    this.savedState = null;
    this.returnTime = 0;
    this.leg = 0;
  }

  get active() { return this.mode !== 'off'; }

  enter(game, cameraRig) {
    if (this.active || (game.state !== 'playing' && game.state !== 'paused')) return false;
    this.savedState = game.state;
    this.savedCamera = cameraRig.snapshot();
    this.free = new FreeCamera(this.savedCamera.position, this.savedCamera.target);
    this.position = copy(this.free.position);
    this.target = copy(this.free.target);
    this.returnTime = 0;
    this.mode = 'free';
    game.state = 'god';
    return true;
  }

  look(dx, dy) { if (this.mode === 'free') this.free.look(dx, dy); }
  stop() { if (this.free) this.free.stop(); }

  beginReturn() {
    if (this.mode !== 'free') return false;
    const end = this.savedCamera;
    const startDirection = unit(sub(this.target, this.position));
    const endDirection = unit(sub(end.target, end.position));
    let middleDirection = add(startDirection, endDirection);
    // Tam ters yöne bakarken düz bir hedef karışımı sıfır olur. Arada yana
    // bakan bir nokta seçerek 180 derece dönüşte yön belirsizliğini önle.
    if (Math.hypot(middleDirection.x, middleDirection.y, middleDirection.z) < 0.1) {
      middleDirection = { x: -startDirection.z, y: 0, z: startDirection.x };
      if (Math.hypot(middleDirection.x, middleDirection.z) < 0.1) middleDirection = { x: 1, y: 0, z: 0 };
    }
    this.middleEye = scale(add(this.position, end.position), 0.5);
    const endDistance = Math.hypot(end.target.x - end.position.x, end.target.y - end.position.y, end.target.z - end.position.z);
    const lookDistance = (this.free.lookDistance + endDistance) / 2;
    this.middleTarget = add(this.middleEye, scale(unit(middleDirection), lookDistance));
    this.middleVelocity = scale(sub(end.position, this.position), 1 / RETURN_DURATION);
    this.eyeMotion = new BezierMotion(this.position, this.free.velocity);
    // Fare bakışının ataleti yoktur. Fare bırakıldığında bakış açısı sabit,
    // hedefin öteleme hızı kameranın hareket hızına eşittir.
    this.targetMotion = new BezierMotion(this.target, this.free.velocity);
    this.eyeMotion.retarget(this.middleEye, this.middleVelocity, RETURN_DURATION / 2);
    this.targetMotion.retarget(this.middleTarget, this.middleVelocity, RETURN_DURATION / 2);
    this.returnTime = 0;
    this.leg = 0;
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
    let remaining = dt;
    while (remaining > 0 && this.mode === 'returning') {
      const step = Math.min(remaining, this.eyeMotion.duration - this.eyeMotion.elapsed);
      this.eyeMotion.advance(step); this.targetMotion.advance(step);
      this.returnTime += step;
      remaining -= step;
      this.position = copy(this.eyeMotion.position);
      this.target = copy(this.targetMotion.position);
      if (this.eyeMotion.elapsed < this.eyeMotion.duration - 1e-10) break;
      if (this.leg === 0) {
        this.leg = 1;
        const endVelocity = this.savedState === 'playing' ? this.savedCamera.velocity : zero();
        const endTargetVelocity = this.savedState === 'playing' ? this.savedCamera.targetVelocity : zero();
        this.eyeMotion.retarget(this.savedCamera.position, endVelocity, RETURN_DURATION / 2);
        this.targetMotion.retarget(this.savedCamera.target, endTargetVelocity, RETURN_DURATION / 2);
      } else {
        this.position = copy(this.savedCamera.position);
        this.target = copy(this.savedCamera.target);
        this.returnTime = RETURN_DURATION;
        this.mode = 'off';
        game.state = this.savedState;
      }
    }
  }

  snapshot() {
    if (!this.active) return { mode: 'off' };
    return { mode: this.mode, returnTime: this.returnTime, savedState: this.savedState,
      position: copy(this.position), target: copy(this.target) };
  }
}
