import * as THREE from 'three/webgpu';
import { uniform, texture, color } from 'three/tsl';
import { CONFIG as C, COLORS, LIGHT, CAMERA } from './config.js';
import { createTextureSet } from './textures.js';
import { createSpaceTextureSet } from './space-textures.js';
import { createPlanetMaterial, createSkyMaterial } from './spherical.js';
import { CameraRig } from './cameras/CameraRig.js';
import { GodMode } from './cameras/GodMode.js';
import { ParticleView } from './graphics/ParticleView.js';
import { createEnvironment, applyEnvironment } from './graphics/Environment.js';
import { BloomEffect } from './graphics/BloomEffect.js';

// Yardımcı: mesh oluştur, konumla, ebeveynine ekle.
function mesh(geometry, material, parent, position = [0, 0, 0]) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...position);
  parent.add(object);
  return object;
}

// S1: Gemi bir scene graph'tır.  root → wing → engine → flame  (4 seviye)
// Çocuğun konumu ebeveynine göredir: root hareket edince hepsi birlikte gider.
export function createShip(textures = createTextureSet()) {
  const root = new THREE.Group();
  // T1/T4/T6: renk (sRGB), normal ve roughness (linear) texture'ları UV ile.
  const surface = { map: textures.shipColor, normalMap: textures.shipNormal, roughnessMap: textures.shipRoughness, roughness: 1 };
  const hullMaterial = new THREE.MeshStandardNodeMaterial({ ...surface, color: COLORS.shipHull, metalness: 0.85, roughness: 0.65 });
  const wingMaterial = new THREE.MeshStandardNodeMaterial({ ...surface, color: COLORS.shipWing, metalness: 0.3 });
  const engineMaterial = new THREE.MeshStandardNodeMaterial({ ...surface, color: COLORS.shipEngine, metalness: 0.5,
    emissive: 0xffffff, emissiveMap: textures.engineEmission, emissiveIntensity: 0.25 });
  const canopyMaterial = new THREE.MeshStandardNodeMaterial({ ...surface, color: COLORS.canopy, metalness: 1, roughness: 0.2 });

  const hull = mesh(new THREE.ConeGeometry(1, 4, 8), hullMaterial, root);
  hull.rotation.x = -Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.7, 12, 8), canopyMaterial, root, [0, 0.5, -0.4]);

  // Alev: emissive texture (T6) × zamanla değişen parlaklık (TSL uniform).
  const glow = uniform(2);
  const flameMaterial = new THREE.MeshStandardNodeMaterial({ map: textures.engineEmission });
  flameMaterial.emissiveNode = texture(textures.engineEmission).rgb.mul(glow);

  const flames = [];
  for (const side of [-1, 1]) {
    const wing = mesh(new THREE.BoxGeometry(2, 0.16, 1.8), wingMaterial, root, [side * 1.5, -0.2, 0.5]);
    const engine = mesh(new THREE.CylinderGeometry(0.33, 0.33, 1.5, 10), engineMaterial, wing, [side * 0.5, 0, 0.3]);
    engine.rotation.x = -Math.PI / 2;
    const flame = mesh(new THREE.ConeGeometry(0.26, 1.2, 10), flameMaterial, engine, [0, -1.15, 0]);
    flame.name = 'animated-flame';
    flame.rotation.z = Math.PI;
    flames.push(flame);
  }
  return { root, flames, glow };
}

// Her asteroid aynı texture'ları kullanır ama farklı bir renk tonu alır.
export function createAsteroidMaterial(textures, shade) {
  const hue = COLORS.asteroidHueMin + shade * (COLORS.asteroidHueMax - COLORS.asteroidHueMin);
  return new THREE.MeshStandardNodeMaterial({
    color: new THREE.Color().setHSL(hue, 0.12, 0.6 + shade * 0.25),
    map: textures.rockColor, normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: textures.rockRoughness, roughness: 1,
  });
}

// SceneView: oyun durumunu (game.js) Three.js nesnelerine çevirir ve çizer.
export class SceneView {
  constructor(container, game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.background);
    // near/far: gezegen (6000) ve gökyüzü (7500) far=9000 içinde kalır.
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
    this.cameraRig = new CameraRig(game.ship);
    this.godMode = new GodMode();
    this.renderer = new THREE.WebGPURenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    container.append(this.renderer.domElement);

    // S3: yıldız ışığı (directional) + hafif ortam ışığı. Gezegenin gece tarafı
    // yalnız ortam ışığı aldığı için karanlık kalır → gündüz/gece sınırı.
    this.scene.add(new THREE.HemisphereLight(COLORS.ambientSky, COLORS.ambientGround, LIGHT.ambientIntensity));
    const starLight = new THREE.DirectionalLight(COLORS.starLight, LIGHT.starIntensity);
    starLight.position.set(...LIGHT.starDirection);
    this.scene.add(starLight);

    this.textures = { ...createTextureSet(), ...createSpaceTextureSet() };
    this.ship = createShip(this.textures);
    this.scene.add(this.ship.root);
    this.planet = mesh(new THREE.SphereGeometry(C.planet.radius, 48, 32), createPlanetMaterial(this.textures),
      this.scene, [C.planet.x, C.planet.y, C.planet.z]);
    // Gökyüzü küresi her karede kameranın merkezine taşınır (sync içinde).
    this.sky = mesh(new THREE.SphereGeometry(7500, 64, 32), createSkyMaterial(this.textures), this.scene);
    this.sky.renderOrder = -100;

    this.rockGeometry = new THREE.IcosahedronGeometry(1, 1);
    this.boltGeometry = new THREE.CylinderGeometry(0.12, 0.12, 3, 6);
    this.boltGeometry.rotateX(Math.PI / 2);
    this.boltMaterial = new THREE.MeshBasicNodeMaterial();
    this.boltMaterial.colorNode = color(COLORS.laser).mul(4); // >1 parlaklık: bloom'da parlar
    this.boltMeshes = [];
    this.asteroidMeshes = [];
    this.particles = new ParticleView(this.scene);
    this.buildAsteroids();

    const resize = () => {
      this.camera.aspect = container.clientWidth / container.clientHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', resize);
    resize();
    this.sync();
  }

  // Renderer hazır olduktan sonra çağrılır (PMREM ve bloom GPU gerektirir).
  setupGraphics() {
    applyEnvironment(this.ship.root, createEnvironment(this.renderer, this.textures.skyColor).texture);
    this.bloomEffect = new BloomEffect(this.renderer, this.scene, this.camera);
  }

  render() { this.bloomEffect.render(); }

  buildAsteroids() {
    for (const m of this.asteroidMeshes) { this.scene.remove(m); m.material.dispose(); }
    this.asteroidMeshes = this.game.asteroids.map(a => {
      const m = mesh(this.rockGeometry, createAsteroidMaterial(this.textures, a.shade), this.scene);
      // Her eksende ölçek <= radius: çarpışma küresi görünen kayayı tamamen kapsar.
      m.scale.set(a.radius, a.radius * (0.65 + a.shade * 0.3), a.radius * (0.75 + a.shade * 0.2));
      return m;
    });
  }

  // Her karede oyun durumunu nesnelere kopyala.
  sync() {
    const g = this.game;
    this.ship.root.position.set(g.ship.x, g.ship.y, g.ship.z);
    // G5: koruma süresince saniyede 5 kez yanıp söner.
    this.ship.root.visible = g.invulnerable === 0 || Math.floor(g.time * 10) % 2 === 0;
    // S1 animasyonu: alevler uzayıp kısalır ve parlaklığı titrer.
    this.ship.flames.forEach((f, i) => { f.scale.y = 0.8 + 0.25 * Math.sin(g.time * 24 + i); });
    this.ship.glow.value = 3.5 + 0.5 * Math.sin(g.time * 18);
    this.planet.rotation.y = g.time * 0.03;

    g.asteroids.forEach((a, i) => {
      const m = this.asteroidMeshes[i];
      m.visible = a.active;
      m.position.set(a.x, a.y, a.z);
      m.rotation.set(a.phase + g.time * a.spin, a.phase * 2 + g.time * a.spin * 0.7, a.phase);
    });

    // Lazerler: gerektiği kadar mesh oluştur, fazlasını gizle.
    while (this.boltMeshes.length < g.bolts.length) {
      this.boltMeshes.push(mesh(this.boltGeometry, this.boltMaterial, this.scene));
    }
    this.boltMeshes.forEach((m, i) => {
      const bolt = g.bolts[i];
      m.visible = Boolean(bolt);
      if (bolt) m.position.set(bolt.x, bolt.y, bolt.z);
    });

    this.particles.sync(g.flashes);

    const activeCamera = this.godMode.active ? this.godMode : this.cameraRig;
    this.camera.position.set(activeCamera.position.x, activeCamera.position.y, activeCamera.position.z);
    this.camera.lookAt(activeCamera.target.x, activeCamera.target.y, activeCamera.target.z);
    this.sky.position.copy(this.camera.position);
  }
}
