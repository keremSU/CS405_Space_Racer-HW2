export const CONFIG = Object.freeze({
  planet: Object.freeze({ x: 0, y: 0, z: -6000, radius: 60 }),
  winRadius: 90,
  minSpeed: 40,
  maxSpeed: 80,
  initialSpeed: 50,
  acceleration: 20,
  steerSpeed: 20,
  boundsX: 26,
  boundsY: 16,
  shipRadius: 3, // Katı gemi geometrisinin ölçülen maksimum yarıçapı ≈ 2.879.
  asteroidCount: 60,
  boltSpeed: 240,
  boltLifetime: 3,
  fireInterval: 0.22,
  invulnerability: 2,
  fixedStep: 1 / 120,
});
