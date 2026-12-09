import { add, sub, scale, copy, zero } from './bezier.js';

export const FREE_CAMERA = Object.freeze({ speed: 40, fastSpeed: 200, sensitivity: 0.003 });

export function unit(vector) {
  const length = Math.hypot(vector.x, vector.y, vector.z);
  return length > 0 ? scale(vector, 1 / length) : { x: 0, y: 0, z: -1 };
}

// Serbest kamera matematiği. Fare/klavye olaylarını main.js gönderir.
// OrbitControls veya FlyControls kullanılmaz.
export class FreeCamera {
  constructor(position, target) {
    this.position = copy(position);
    this.target = copy(target);
    const difference = sub(target, position);
    this.lookDistance = Math.max(1, Math.hypot(difference.x, difference.y, difference.z));
    const direction = unit(difference);
    this.yaw = Math.atan2(direction.x, -direction.z);
    this.pitch = Math.asin(Math.max(-1, Math.min(1, direction.y)));
    this.velocity = zero();
  }

  look(dx, dy) {
    this.yaw += dx * FREE_CAMERA.sensitivity;
    this.pitch -= dy * FREE_CAMERA.sensitivity;
    // Tam yukarı/aşağı bakışta lookAt'ın up vektörüyle çakışmasını önle.
    const limit = Math.PI / 2 - 0.02;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  }

  update(dt, input = {}) {
    if (dt <= 0) return;
    const forward = {
      x: Math.sin(this.yaw) * Math.cos(this.pitch),
      y: Math.sin(this.pitch),
      z: -Math.cos(this.yaw) * Math.cos(this.pitch),
    };
    const right = { x: Math.cos(this.yaw), y: 0, z: Math.sin(this.yaw) };
    let movement = add(scale(forward, input.forward || 0), scale(right, input.right || 0));
    movement.y += input.up || 0;
    const length = Math.hypot(movement.x, movement.y, movement.z);
    if (length > 1) movement = scale(movement, 1 / length);
    const speed = input.fast ? FREE_CAMERA.fastSpeed : FREE_CAMERA.speed;
    this.velocity = scale(movement, speed);
    this.position = add(this.position, scale(this.velocity, dt));
    this.target = add(this.position, scale(forward, this.lookDistance));
  }

  stop() { this.velocity = zero(); }
}
