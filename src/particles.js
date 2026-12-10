import { EFFECTS, COLORS, rgb } from './config.js';

export const EXPLOSION_LIFETIME = EFFECTS.explosionLifetime;
export const PARTICLES_PER_EXPLOSION = EFFECTS.particlesPerExplosion;

// Bir patlamanın i'nci parçacığı. Konum = merkez + yön × hız × yaş.
// Yönler küre üzerine eşit dağılsın diye "Fibonacci küresi" kullanılır:
// y yukarıdan aşağı eşit adımlarla, açı ise altın açı (≈137.5°) ile ilerler.
// Yaş oyun saatinden geldiği için pause ve God mode parçacıkları da dondurur.
export function sampleParticle(explosion, index) {
  const progress = Math.min(1, explosion.age / EXPLOSION_LIFETIME);
  const y = 1 - 2 * (index + 0.5) / PARTICLES_PER_EXPLOSION;
  const angle = index * Math.PI * (3 - Math.sqrt(5)) + explosion.radius;
  const horizontal = Math.sqrt(1 - y * y);
  const speed = 5 + explosion.radius * 2 + (index % 4) * 1.5;
  const distance = explosion.radius * 0.3 + speed * explosion.age;
  // 1'den büyük parlaklık (HDR) bloom'un parlamasını sağlar; zamanla 0'a iner.
  const brightness = 4 * (1 - progress) ** 2;
  const color = rgb(explosion.laserHit ? COLORS.explosionLaser : COLORS.explosionCrash);
  return {
    x: explosion.x + Math.cos(angle) * horizontal * distance,
    y: explosion.y + y * distance,
    z: explosion.z + Math.sin(angle) * horizontal * distance,
    size: (0.16 + (index % 3) * 0.07) * (1 - progress),
    red: brightness * color[0],
    green: brightness * color[1],
    blue: brightness * color[2],
  };
}
