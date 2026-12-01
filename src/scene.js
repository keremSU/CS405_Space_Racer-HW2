import * as THREE from 'three/webgpu';
import { uniform, texture } from 'three/tsl';
import { CONFIG as C } from './config.js';
import { createTextureSet } from './textures.js';

function mesh(geometry, material, parent, position = [0, 0, 0]) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...position);
  parent.add(object);
  return object;
}

export function createShip(textures = createTextureSet()) {
  const root = new THREE.Group();
  root.name = 'ship-root';
  const surface = { map: textures.shipColor, normalMap: textures.shipNormal, roughnessMap: textures.shipRoughness, roughness: 1 };
  const hullMaterial = new THREE.MeshStandardNodeMaterial({ ...surface, color: 0xffffff, metalness: 0.45 });
  const wingMaterial = new THREE.MeshStandardNodeMaterial({ ...surface, color: 0x91b8d4, metalness: 0.3 });
  const engineMaterial = new THREE.MeshStandardNodeMaterial({ ...surface, color: 0xa5b2c2, metalness: 0.5,
    emissive: 0xffffff, emissiveMap: textures.engineEmission, emissiveIntensity: 0.25 });
  const hull = mesh(new THREE.ConeGeometry(1, 4, 8), hullMaterial, root);
  hull.name = 'hull';
  hull.rotation.x = -Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshStandardNodeMaterial({ ...surface, color: 0x28658e, metalness: 0.3, roughness: 0.4 }), root, [0, 0.5, -0.4]);
  const glow = uniform(2);
  const flameMaterial = new THREE.MeshStandardNodeMaterial({ map: textures.engineEmission });
  // UV ile emissive texture okunur, oyun zamanına bağlı uniform ile çarpılır.
  // Bu TSL denemesi planet spherical mapping yerine geçmez.
  flameMaterial.emissiveNode = texture(textures.engineEmission).rgb.mul(glow);
  const flames = [];
  for (const side of [-1, 1]) {
    const wing = mesh(new THREE.BoxGeometry(2, 0.16, 1.8), wingMaterial, root, [side * 1.5, -0.2, 0.5]);
    wing.name = side < 0 ? 'left-wing' : 'right-wing';
    const engine = mesh(new THREE.CylinderGeometry(0.33, 0.33, 1.5, 10), engineMaterial, wing, [side * 0.5, 0, 0.3]);
    engine.name = 'engine';
    engine.rotation.x = -Math.PI / 2;
    const flame = mesh(new THREE.ConeGeometry(0.26, 1.2, 10), flameMaterial, engine, [0, -1.15, 0]);
    flame.name = 'animated-flame';
    flame.rotation.z = Math.PI;
    flames.push(flame);
  }
  // root → wing → engine → flame: parent değişirse çocuklar da taşınır.
  return { root, flames, glow };
}

export function createAsteroidMaterial(textures, shade) {
  return new THREE.MeshStandardNodeMaterial({
    color: new THREE.Color().setHSL(0.06 + shade * 0.06, 0.12, 0.6 + shade * 0.25),
    map: textures.rockColor, normalMap: textures.rockNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: textures.rockRoughness, roughness: 1,
  });
}

export class SceneView {
  constructor(container, game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030917);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.5, 9000);
    this.renderer = new THREE.WebGPURenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    container.append(this.renderer.domElement);
    this.renderer.domElement.setAttribute('aria-label', 'Space Racer 3D görünümü');
    this.scene.add(new THREE.HemisphereLight(0x99bbee, 0x101527, 0.55));
    const starLight = new THREE.DirectionalLight(0xffe2b3, 3.5);
    starLight.position.set(300, 100, 200);
    this.scene.add(starLight);
    this.textures = createTextureSet();
    this.ship = createShip(this.textures);
    this.scene.add(this.ship.root);
    this.planet = mesh(new THREE.SphereGeometry(C.planet.radius, 48, 32),
      new THREE.MeshStandardNodeMaterial({ color: 0x3477ad, roughness: 0.9 }), this.scene,
      [C.planet.x, C.planet.y, C.planet.z]);
    // Geçici yıldız noktaları: T3'ün texture sky gereksinimini karşılamaz.
    const positions = [];
    for (let i = 0; i < 900; i++) {
      const y = 1 - 2 * (i + 0.5) / 900;
      const angle = i * Math.PI * (3 - Math.sqrt(5));
      const r = Math.sqrt(1 - y * y);
      positions.push(3500 * r * Math.cos(angle), 3500 * y, 3500 * r * Math.sin(angle));
    }
    const starsGeometry = new THREE.BufferGeometry();
    starsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.stars = new THREE.Points(starsGeometry, new THREE.PointsMaterial({ color: 0x91a9cb, size: 3, sizeAttenuation: true, depthWrite: false }));
    this.scene.add(this.stars);
    this.asteroidMeshes = [];
    this.boltMeshes = new Map();
    this.flashMeshes = new Map();
    this.rockGeometry = new THREE.IcosahedronGeometry(1, 1);
    this.boltGeometry = new THREE.CylinderGeometry(0.12, 0.12, 3, 6);
    this.boltGeometry.rotateX(Math.PI / 2);
    this.boltMaterial = new THREE.MeshBasicNodeMaterial({ color: 0x6affff });
    this.flashGeometry = new THREE.IcosahedronGeometry(1, 1);
    this.buildAsteroids();
    this.resize = () => {
      const width = container.clientWidth, height = container.clientHeight;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
    };
    window.addEventListener('resize', this.resize);
    this.resize();
    this.sync();
  }

  buildAsteroids() {
    for (const m of this.asteroidMeshes) { this.scene.remove(m); m.material.dispose(); }
    this.asteroidMeshes = this.game.asteroids.map(a => {
      const material = createAsteroidMaterial(this.textures, a.shade);
      const m = mesh(this.rockGeometry, material, this.scene);
      // Her eksende ölçek <= radius; collision küresi görünür kayayı kapsar.
      m.scale.set(a.radius, a.radius * (0.65 + a.shade * 0.3), a.radius * (0.75 + a.shade * 0.2));
      return m;
    });
  }

  syncCollection(map, items, create, update) {
    const live = new Set(items);
    for (const [key, object] of map) {
      if (live.has(key)) continue;
      this.scene.remove(object);
      if (object.userData.ownMaterial) object.material.dispose();
      map.delete(key);
    }
    for (const item of items) {
      if (!map.has(item)) { const object = create(item); this.scene.add(object); map.set(item, object); }
      const object = map.get(item);
      object.position.set(item.x, item.y, item.z);
      update?.(object, item);
    }
  }

  sync() {
    const g = this.game;
    this.ship.root.position.set(g.ship.x, g.ship.y, g.ship.z);
    this.ship.root.visible = g.invulnerable === 0 || Math.floor(g.time * 10) % 2 === 0;
    this.ship.flames.forEach((f, i) => { f.scale.y = 0.8 + 0.25 * Math.sin(g.time * 24 + i); });
    this.ship.glow.value = 1.5 + 0.5 * Math.sin(g.time * 18);
    this.planet.rotation.y = g.time * 0.03;
    g.asteroids.forEach((a, i) => {
      const m = this.asteroidMeshes[i];
      m.visible = a.active;
      m.position.set(a.x, a.y, a.z);
      m.rotation.set(a.phase + g.time * a.spin, a.phase * 2 + g.time * a.spin * 0.7, a.phase);
    });
    this.syncCollection(this.boltMeshes, g.bolts, () => new THREE.Mesh(this.boltGeometry, this.boltMaterial));
    this.syncCollection(this.flashMeshes, g.flashes, f => {
      const m = new THREE.Mesh(this.flashGeometry, new THREE.MeshBasicNodeMaterial({ color: f.laserHit ? 0xffc56e : 0xff5566, wireframe: true, transparent: true, depthWrite: false }));
      m.userData.ownMaterial = true;
      return m;
    }, (m, f) => {
      m.scale.setScalar(f.radius * (1 + 3 * f.age / 0.4));
      m.material.opacity = 1 - f.age / 0.4;
    });
    // Geçici doğrusal takip kamerası; S2 Bézier kamerası değildir.
    this.camera.position.set(g.ship.x * 0.65, g.ship.y * 0.65 + 6, g.ship.z + 18);
    this.camera.lookAt(g.ship.x * 0.7, g.ship.y * 0.7, g.ship.z - 65);
    this.stars.position.copy(this.camera.position);
  }
}
