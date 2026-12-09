export const copy = p => ({ x: p.x, y: p.y, z: p.z });
export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (p, s) => ({ x: p.x * s, y: p.y * s, z: p.z * s });
export const zero = () => ({ x: 0, y: 0, z: 0 });

// Kendi Bernstein değerlendirmemiz: Three.js Curve sınıfları kullanılmaz.
export function cubicBezier(points, t) {
  const s = 1 - t;
  const weights = [s ** 3, 3 * s * s * t, 3 * s * t * t, t ** 3];
  let result = zero();
  for (let i = 0; i < 4; i++) result = add(result, scale(points[i], weights[i]));
  return result;
}

// dB/dt değil dB/d(saniye): t = elapsed / duration olduğundan süreye böl.
export function cubicVelocity(points, t, duration) {
  const s = 1 - t;
  const first = scale(sub(points[1], points[0]), 3 * s * s / duration);
  const middle = scale(sub(points[2], points[1]), 6 * s * t / duration);
  const last = scale(sub(points[3], points[2]), 3 * t * t / duration);
  return add(add(first, middle), last);
}

export function curveFromMotion(position, velocity, end, endVelocity, duration) {
  if (!(duration > 0)) throw new RangeError('Curve duration must be positive');
  return [copy(position), add(position, scale(velocity, duration / 3)),
    sub(end, scale(endVelocity, duration / 3)), copy(end)];
}

export class BezierMotion {
  constructor(position, velocity = zero()) {
    this.position = copy(position);
    this.velocity = copy(velocity);
  }

  retarget(end, endVelocity, duration) {
    // Yeni P1 mevcut hızdan kurulur: yeniden hedeflemede C¹ sürekliliği.
    this.points = curveFromMotion(this.position, this.velocity, end, endVelocity, duration);
    this.duration = duration;
    this.elapsed = 0;
  }

  advance(dt) {
    if (!this.points || dt <= 0) return;
    this.elapsed = Math.min(this.duration, this.elapsed + dt);
    const t = this.elapsed / this.duration;
    this.position = cubicBezier(this.points, t);
    this.velocity = cubicVelocity(this.points, t, this.duration);
  }
}
