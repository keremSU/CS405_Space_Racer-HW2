import * as THREE from 'three/webgpu';
import { vec3, positionLocal, texture } from 'three/tsl';
import { createSpaceTextureSet } from '../../src/space-textures.js';
import { makeTexture } from '../../src/textures.js';
import { createPlanetMaterial, createSkyMaterial, sphericalSample, sphericalUV } from '../../src/spherical.js';

const maps = createSpaceTextureSet();
const results = {};
const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: new URLSearchParams(location.search).has('webgl') });
await renderer.init();

function panel(label) {
  const div = document.createElement('div'); div.className = 'view';
  const span = document.createElement('span'); span.className = 'label'; span.textContent = label;
  const canvas = document.createElement('canvas'); canvas.width = 700; canvas.height = 350;
  div.append(span, canvas); document.getElementById('views').append(div);
  return canvas;
}
function show(scene, camera, label, width = 700, height = 350) {
  const canvas = panel(label);
  canvas.width = width; canvas.height = height;
  renderer.setSize(width, height); renderer.setRenderTarget(null); renderer.render(scene, camera);
  // Görsel testin anlık çıktısı; üretim sahnesinde ekstra canvas/copy yok.
  canvas.getContext('2d').drawImage(renderer.domElement, 0, 0);
}
async function read(scene, camera, width = 258, height = 128) {
  const target = new THREE.RenderTarget(width, height, { type: THREE.UnsignedByteType, depthBuffer: true });
  renderer.setRenderTarget(target); renderer.render(scene, camera);
  const pixels = await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height);
  renderer.setRenderTarget(null); target.dispose();
  return pixels;
}

const planetScene = new THREE.Scene(); planetScene.background = new THREE.Color(0x07101c);
const sphere = new THREE.SphereGeometry(2.4, 96, 64);
sphere.deleteAttribute('uv'); // T2 hazır sphere UV'lerinden bağımsız çalışmalı.
const planet = new THREE.Mesh(sphere, createPlanetMaterial(maps)); planetScene.add(planet);
planetScene.add(new THREE.HemisphereLight(0x8da9d0, 0x010309, 0.12));
const sun = new THREE.DirectionalLight(0xffe5c2, 3.5); sun.position.set(-5, 3, 2); planetScene.add(sun);
const camera = new THREE.PerspectiveCamera(43, 2, 0.1, 9000);
camera.position.set(-0.5, 0.5, 10); camera.lookAt(0, 0, 0);
show(planetScene, camera, 'Gezegen · yerel konumdan TSL · gündüz/gece');
results.noUVAttribute = !sphere.hasAttribute('uv');

// Birlikte döndürülen kamera+ışık+gezegen aynı local yüzeyi göstermeli.
const original = await read(planetScene, camera);
const angle = 0.9, axis = new THREE.Vector3(0, 1, 0);
planet.rotation.y = angle; camera.position.applyAxisAngle(axis, angle); camera.lookAt(0, 0, 0);
sun.position.applyAxisAngle(axis, angle);
const coRotated = await read(planetScene, camera);
results.coRotationMeanError = original.reduce((sum, b, i) => sum + Math.abs(b - coRotated[i]), 0) / original.length;

const skyScene = new THREE.Scene();
const sky = new THREE.Mesh(new THREE.SphereGeometry(7500, 64, 32), createSkyMaterial(maps));
sky.renderOrder = -100; skyScene.add(sky);
const skyCamera = new THREE.PerspectiveCamera(65, 2, 0.5, 9000); skyCamera.lookAt(0, 0, -1);
show(skyScene, skyCamera, 'Kamera merkezli sky sphere · yıldız ve nebula texture');
const skyBefore = await read(skyScene, skyCamera);
const translation = new THREE.Vector3(200, -50, -1000);
sky.position.copy(translation); skyCamera.position.copy(translation); skyCamera.lookAt(translation.clone().add(new THREE.Vector3(0, 0, -1)));
const skyAfter = await read(skyScene, skyCamera);
results.skyTranslationMeanError = skyBefore.reduce((s, b, i) => s + Math.abs(b - skyAfter[i]), 0) / skyBefore.length;
const foreground = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicNodeMaterial({ color: 0xff0000, toneMapped: false }));
foreground.position.copy(translation).add(new THREE.Vector3(0, 0, -4)); skyScene.add(foreground);
const depth = await read(skyScene, skyCamera);
results.foregroundCenter = [...depth.slice((64 * 258 + 129) * 4, (64 * 258 + 129) * 4 + 3)];

// Keskin, periyodik bir desen dikişte yanlış mip seçilmesini görünür kılar.
const stripeData = new Uint8Array(512 * 256 * 4);
for (let y = 0; y < 256; y++) for (let x = 0; x < 512; x++) {
  const c = Math.cos(x / 512 * Math.PI * 64) > 0 ? 255 : 0;
  stripeData.set([c, c, c, 255], (y * 512 + x) * 4);
}
const stripe = makeTexture('seam-test', stripeData, 512, true, 256);
const direction = vec3(-1, positionLocal.y.mul(0.6), positionLocal.x.mul(0.25));
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10); ortho.position.z = 3;
const seamScene = new THREE.Scene();
const planeGeometry = new THREE.PlaneGeometry(2, 2); planeGeometry.deleteAttribute('uv');
const plane = new THREE.Mesh(planeGeometry, new THREE.MeshBasicNodeMaterial({ colorNode: sphericalSample(stripe, direction).rgb, toneMapped: false }));
seamScene.add(plane);
const fixed = await read(seamScene, ortho);
show(seamScene, ortho, 'Dikiş düzeltmesi açık · analitik texture gradients', 258, 128);
plane.material = new THREE.MeshBasicNodeMaterial({ colorNode: texture(stripe, sphericalUV(direction).uv).rgb, toneMapped: false });
const implicit = await read(seamScene, ortho);
show(seamScene, ortho, 'Hatalı karşılaştırma · örtük UV türevi dikişte mip atlar', 258, 128);
const center = (64 * 258 + 129) * 4;
results.seamFixed = fixed[center]; results.seamImplicit = implicit[center];
results.mipLevels = Object.fromEntries(Object.entries(maps).map(([name, t]) => [name, renderer.backend.get(t).texture?.mipLevelCount ?? null]));
results.backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2';
document.getElementById('result').textContent = JSON.stringify(results);
window.spaceLab = results;
