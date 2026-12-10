// =====================================================================
//  AYARLAR — oynanış, renk, ışık, kamera ve efekt değerleri burada.
//  Model ölçüleri ve küçük animasyon değerleri scene.js içinde kalır.
//  Bir değeri değiştir, kaydet; Vite sayfayı kendisi yeniler.
//  Renkler 0xRRGGBB biçiminde (CSS'teki #RRGGBB ile aynı).
// =====================================================================

// --- Oynanış ---------------------------------------------------------
export const CONFIG = {
  planet: { x: 0, y: 0, z: -6000, radius: 60 },
  winRadius: 90,          // gezegen merkezine bu kadar yaklaşınca kazanırsın (1.5 × yarıçap)
  minSpeed: 40,           // birim / saniye
  maxSpeed: 80,
  initialSpeed: 50,
  acceleration: 20,       // Shift / Ctrl ile hız değişimi (birim / s²)
  steerSpeed: 20,         // sağ-sol / yukarı-aşağı hızı
  boundsX: 26,            // geminin gidebileceği koridorun yarı genişliği
  boundsY: 16,
  shipRadius: 3,          // geminin çarpışma küresi
  asteroidCount: 60,
  boltSpeed: 240,         // lazer hızı
  boltLifetime: 3,        // lazer kaç saniye sonra kaybolur
  fireInterval: 0.22,     // iki atış arası en kısa süre (s)
  invulnerability: 2,     // çarpışmadan sonraki koruma süresi (s)
  lives: 3,
  fixedStep: 1 / 120,     // simülasyon adımı (s); main.js her karede bu adımlarla ilerler
};

// --- Renkler ---------------------------------------------------------
export const COLORS = {
  background: 0x030917,
  starLight: 0xffe2b3,      // yıldız (directional light) rengi
  ambientSky: 0x99bbee,     // HemisphereLight üst rengi
  ambientGround: 0x101527,  // HemisphereLight alt rengi
  shipHull: 0xffffff,       // texture rengiyle çarpılır; beyaz = texture olduğu gibi
  shipWing: 0x91b8d4,
  shipEngine: 0xa5b2c2,
  canopy: 0x5895bb,
  engineGlow: 0x1fccff,     // motor emissive texture'ının rengi
  laser: 0x6affff,
  explosionLaser: 0xff6010, // lazerle vurulan asteroidin parçacıkları
  explosionCrash: 0xff1e06, // gemiye çarpan asteroidin parçacıkları
  asteroidHueMin: 0.06,     // asteroid renk tonu aralığı (0–1, HSL)
  asteroidHueMax: 0.12,
  planetOcean: 0x063669,
  planetLand: 0x385d21,
  planetMountain: 0x9a7f6e,
  planetIce: 0xd1e5f2,
  nebula: 0x1c1a33,
};

// --- Işık ------------------------------------------------------------
export const LIGHT = {
  starIntensity: 3.5,
  starDirection: [1, 0.2, 0.15], // ışığın geldiği yön; x büyüdükçe gezegenin yarısı gölgede kalır
  ambientIntensity: 0.35,        // düşürürsen gezegenin gece tarafı daha karanlık olur
};

// --- Kamera ----------------------------------------------------------
export const CAMERA = {
  fov: 60,
  near: 0.5,
  far: 9000,
  introSegmentDuration: 1.6, // açılış uçuşunun her Bézier parçası (s)
  transitionDuration: 1.2,   // takip ↔ kokpit geçişi (s)
  responseDuration: 0.45,    // takip kamerasının gemiye yetişme süresi (s)
  godReturnDuration: 1.4,    // God mode'dan dönüş (s)
  freeSpeed: 40,             // God mode hareket hızı
  freeFastSpeed: 200,        // Shift basılıyken
  mouseSensitivity: 0.003,
};

// --- Efektler --------------------------------------------------------
export const EFFECTS = {
  bloomStrength: 0.35,
  bloomRadius: 0.25,
  bloomThreshold: 1.2,       // bu parlaklığın üstü parlar
  environmentIntensity: 30,  // gemideki gökyüzü yansımasının gücü
  explosionLifetime: 0.9,
  particlesPerExplosion: 28,
};

// 0xRRGGBB → [r, g, b] (0–1). Texture üretirken kullanılır.
export function rgb(hex) {
  return [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];
}
