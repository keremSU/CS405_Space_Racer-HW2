import * as THREE from 'three/webgpu';
import { createShip, createAsteroidMaterial } from '../../src/scene.js';
import { createTextureSet } from '../../src/textures.js';

const textures = createTextureSet();
const cases = [
  ['Gemi · renk + normal + roughness + emissive', 'ship', 'full'],
  ['Gemi · texture kapalı', 'ship', 'plain'],
  ['Asteroid · renk + normal + roughness', 'rock', 'full'],
  ['Asteroid · yalnız normal map kapalı', 'rock', 'no-normal'],
];
const results = [];
for (const [label, type, mode] of cases) {
  const container = document.createElement('div'); container.className = 'view';
  const title = document.createElement('span'); title.className = 'label'; title.textContent = label;
  container.append(title); document.getElementById('views').append(container);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x101d2b);
  const object = type === 'ship' ? createShip(textures).root : new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 2), createAsteroidMaterial(textures, 0.7));
  if (type === 'rock') object.rotation.set(0.4, 0.6, 0.1);
  if (mode !== 'full') object.traverse(m => {
    if (!m.isMesh) return;
    m.material.normalMap = null;
    if (mode === 'plain') {
      m.material.map = null; m.material.roughnessMap = null; m.material.emissiveMap = null;
      m.material.emissiveNode = null; m.material.roughness = 0.6;
    }
  });
  scene.add(object);
  scene.add(new THREE.HemisphereLight(0xcadcf0, 0x102035, 1));
  const key = new THREE.DirectionalLight(0xffe0b6, 4); key.position.set(-5, 6, 8); scene.add(key);
  const camera = new THREE.PerspectiveCamera(43, container.clientWidth / container.clientHeight, 0.1, 100);
  camera.position.set(6, 5, 9); camera.lookAt(0, 0, 0);
  const renderer = new THREE.WebGPURenderer({ antialias: true });
  renderer.setSize(container.clientWidth, container.clientHeight);
  container.append(renderer.domElement);
  await renderer.init(); renderer.render(scene, camera);
  const levels = Object.values(textures).map(t => renderer.backend.get(t).texture?.mipLevelCount ?? null);
  results.push({ label, backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2', levels });
}
window.textureLab = { results };
