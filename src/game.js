import { CONFIG as C } from './config.js';
import { distanceSquared, movingSpheres } from './collision.js';
import { EXPLOSION_LIFETIME } from './particles.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const copy = p => ({ x: p.x, y: p.y, z: p.z });

// Basit sabit tohumlu rastgele sayı üreteci (LCG): her oyunda aynı asteroid düzeni.
function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Oyunun kuralları. Burada Three.js veya HTML yok: yalnız sayılar.
// Durumlar: 'start' → 'playing' ⇄ 'paused' / 'god' → 'win' veya 'gameover'.
// Her şey hız × dt ile hareket eder; 60 Hz ve 144 Hz'de oyun aynı davranır.
export class SpaceGame {
  constructor(seed = 405) {
    this.seed = seed;
    this.reset();
  }

  reset() {
    this.state = 'start';
    this.time = 0;
    this.ship = { x: 0, y: 0, z: 0 };
    this.speed = C.initialSpeed;
    this.lives = C.lives;
    this.score = 0;
    this.invulnerable = 0;
    this.cooldown = 0;
    this.nextBoltId = 0;
    this.bolts = [];
    this.flashes = [];
    const random = seededRandom(this.seed);
    this.asteroids = Array.from({ length: C.asteroidCount }, (_, id) => {
      const a = {
        id,
        x: (random() - 0.5) * 58,
        y: (random() - 0.5) * 34,
        z: -100 - id * 92,
        radius: 1.4 + random() * 2.2,
        phase: random() * Math.PI * 2,
        drift: id % 3 === 0 ? 1.8 : 0,
        spin: 0.15 + random() * 0.65,
        shade: random(),
        active: true,
      };
      // İlk asteroid ateş etmeyi öğrenmek için başlangıç hattına konur.
      if (id === 0) { a.x = 0; a.y = 0; a.drift = 0; }
      a.baseX = a.x;
      a.previous = copy(a);
      return a;
    });
  }

  start() { if (this.state === 'start') this.state = 'playing'; }
  togglePause() {
    if (this.state === 'playing') this.state = 'paused';
    else if (this.state === 'paused') this.state = 'playing';
  }
  restart() { this.reset(); this.start(); }

  get distance() { return Math.sqrt(distanceSquared(this.ship, C.planet)); }

  destroy(asteroid, laserHit) {
    asteroid.active = false;
    this.flashes.push({ ...copy(asteroid), age: 0, radius: asteroid.radius, laserHit });
    if (laserHit) this.score++;
  }

  update(dt, input = {}) {
    if (this.state !== 'playing' || dt <= 0) return;
    this.time += dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.flashes = this.flashes.filter(f => (f.age += dt) < EXPLOSION_LIFETIME);
    const previousShip = copy(this.ship);
    this.speed = clamp(this.speed + (input.throttle || 0) * C.acceleration * dt, C.minSpeed, C.maxSpeed);
    let ix = input.x || 0, iy = input.y || 0;
    const length = Math.hypot(ix, iy);
    if (length > 1) { ix /= length; iy /= length; }
    this.ship.x = clamp(this.ship.x + ix * C.steerSpeed * dt, -C.boundsX, C.boundsX);
    this.ship.y = clamp(this.ship.y + iy * C.steerSpeed * dt, -C.boundsY, C.boundsY);
    this.ship.z -= this.speed * dt;

    for (const a of this.asteroids) {
      if (!a.active) continue;
      a.previous = copy(a);
      a.x = a.baseX + a.drift * (Math.sin(this.time * 0.6 + a.phase) - Math.sin(a.phase));
    }
    if (input.fire && this.cooldown === 0) {
      this.bolts.push({ ...copy(this.ship), z: this.ship.z - 3, id: this.nextBoltId++, age: 0 });
      this.cooldown = C.fireInterval;
    }
    // G4: lazer bu karede 'previous'tan 'bolt'a giden bir doğru parçası çizer.
    // Yalnız son konumu test etseydik hızlı lazer asteroidin içinden atlayabilirdi.
    for (const bolt of this.bolts) {
      const previous = copy(bolt);
      bolt.z -= C.boltSpeed * dt;
      bolt.age += dt;
      let nearest = null, hitTime = Infinity;
      for (const a of this.asteroids) {
        if (!a.active) continue;
        const t = movingSpheres(previous, bolt, 0.18, a.previous, a, a.radius);
        if (t !== null && t < hitTime) { nearest = a; hitTime = t; }
      }
      if (nearest) { this.destroy(nearest, true); bolt.age = C.boltLifetime; }
    }
    this.bolts = this.bolts.filter(b => b.age < C.boltLifetime);

    // G5: gemi–asteroid çarpışması (koruma süresinde test edilmez).
    for (const a of this.asteroids) {
      if (!a.active || this.invulnerable > 0) continue;
      if (movingSpheres(previousShip, this.ship, C.shipRadius, a.previous, a, a.radius) !== null) {
        this.destroy(a, false);
        this.lives--;
        this.invulnerable = C.invulnerability;
        if (this.lives === 0) { this.state = 'gameover'; break; }
      }
    }
    if (this.state === 'playing' && this.distance <= C.winRadius) this.state = 'win';
  }
}
