import './style.css';
import { CONFIG as C } from './config.js';
import { SpaceGame } from './game.js';
import { SceneView } from './scene.js';

const game = new SpaceGame();
const keys = new Set();
const $ = id => document.getElementById(id);
let view;
let previousTime;
let accumulator = 0;
let ready = false;
let dragPointer = null;
let pointerX = 0;
let pointerY = 0;
const names = { start: 'Hazır', playing: 'Uçuş', paused: 'Duraklatıldı', god: 'God mode', gameover: 'Oyun bitti', win: 'Hedefe ulaşıldı' };

function updateHUD() {
  $('state').textContent = game.state === 'playing' && view.cameraRig.isIntro ? 'Açılış uçuşu' : names[game.state];
  $('lives').textContent = `${game.lives} / 3`;
  $('score').textContent = game.score;
  $('distance').textContent = `${Math.ceil(game.distance)} u`;
  $('speed').textContent = `${game.speed.toFixed(0)} u/s`;
  const cameraName = view.cameraRig.view === 'chase' ? 'Takip' : 'Kokpit';
  let cameraLabel = cameraName;
  if (view.cameraRig.isIntro) cameraLabel = 'Açılış';
  else if (view.cameraRig.phase === 'transition') cameraLabel = `Geçiş → ${cameraName}`;
  if (view.godMode.mode === 'free') cameraLabel = 'Serbest';
  else if (view.godMode.mode === 'returning') cameraLabel = 'Dönüş';
  $('camera-mode').textContent = cameraLabel;
  $('overlay').hidden = game.state === 'playing' || game.state === 'god';
  $('footer-left').textContent = view.godMode.active ? 'Fare sürükle: bak · WASD: hareket · Q/E: aşağı/yukarı · Shift: hızlan' : 'WASD: yön · Space: ateş';
  $('footer-right').textContent = view.godMode.active ? 'G: oyun kamerasına dön' : 'C: kamera · G: God mode · P: duraklat';
  if (view.godMode.mode === 'returning') {
    $('footer-left').textContent = 'Oyun kamerasına dönülüyor; yarış bekliyor.';
    $('footer-right').textContent = '';
  }
  const content = {
    start: ['Space Racer', 'Asteroidlerden kaç veya lazerle vur. Üç canın bitmeden gezegene ulaş.', 'Uçuşu başlat'],
    paused: ['Duraklatıldı', 'P ile veya aşağıdaki düğmeyle devam edebilirsin.', 'Devam et'],
    gameover: ['Oyun bitti', `Skor: ${game.score}. R ile yeniden başlayabilirsin.`, 'Yeniden başlat'],
    win: ['Gezegene ulaştın', `Skor: ${game.score} · Kalan can: ${game.lives}`, 'Yeniden başlat'],
  }[game.state];
  if (content) {
    $('title').textContent = content[0];
    $('message').textContent = content[1];
    $('action').textContent = content[2];
  }
}

function restart() {
  view.godMode.reset();
  stopDragging();
  game.restart();
  keys.clear();
  accumulator = 0;
  view.buildAsteroids();
  view.cameraRig.beginIntro(game.ship);
}

function action() {
  if (!ready) return;
  if (game.state === 'start') { view.cameraRig.beginIntro(game.ship); game.start(); }
  else if (game.state === 'paused') game.togglePause();
  else if (game.state === 'win' || game.state === 'gameover') restart();
  $('action').blur();
  updateHUD();
}
$('action').addEventListener('click', action);

function stopDragging() {
  if (!view) return;
  const canvas = view.renderer.domElement;
  const pointer = dragPointer;
  dragPointer = null;
  if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
  canvas.style.cursor = view.godMode.mode === 'free' ? 'grab' : 'default';
}

function toggleGodMode() {
  if (view.godMode.mode === 'returning') return;
  if (view.godMode.mode === 'free') view.godMode.beginReturn();
  else if (!view.godMode.enter(game, view.cameraRig)) return;
  keys.clear();
  accumulator = 0;
  stopDragging();
  updateHUD();
}

function connectMouse() {
  const canvas = view.renderer.domElement;
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || view.godMode.mode !== 'free') return;
    e.preventDefault();
    dragPointer = e.pointerId;
    pointerX = e.clientX; pointerY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', e => {
    if (dragPointer !== e.pointerId || view.godMode.mode !== 'free') return;
    view.godMode.look(e.clientX - pointerX, e.clientY - pointerY);
    pointerX = e.clientX; pointerY = e.clientY;
  });
  canvas.addEventListener('pointerup', stopDragging);
  canvas.addEventListener('pointercancel', stopDragging);
  canvas.addEventListener('lostpointercapture', stopDragging);
}

const handled = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyG', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Space', 'KeyP', 'KeyR', 'KeyC', 'Enter']);
window.addEventListener('keydown', e => {
  if (!handled.has(e.code)) return;
  e.preventDefault();
  if (!ready) return;
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyP') { game.togglePause(); accumulator = 0; updateHUD(); }
  if (e.code === 'KeyR') { restart(); updateHUD(); }
  if (e.code === 'KeyC' && game.state === 'playing') view.cameraRig.toggleView(game.ship);
  if (e.code === 'KeyG') toggleGodMode();
  if (e.code === 'Enter') action();
});
window.addEventListener('keyup', e => keys.delete(e.code));
function loseFocus() {
  keys.clear();
  stopDragging();
  if (view) view.godMode.stop();
  if (game.state === 'playing') { game.togglePause(); accumulator = 0; updateHUD(); }
}
window.addEventListener('blur', loseFocus);
document.addEventListener('visibilitychange', () => { if (document.hidden) loseFocus(); });
const pressed = (...codes) => codes.some(c => keys.has(c)) ? 1 : 0;

async function boot() {
  try {
    view = new SceneView($('viewport'), game);
    await view.renderer.init();
    await view.renderer.compileAsync(view.scene, view.camera);
    connectMouse();
    ready = true;
    $('action').disabled = false;
    updateHUD();
    view.renderer.setAnimationLoop(timestamp => {
      const dt = previousTime === undefined ? 0 : Math.min((timestamp - previousTime) / 1000, 0.25);
      previousTime = timestamp;
      // Sabit küçük simülasyon adımları, farklı ekran hızlarında aynı davranışı verir.
      // Pause durumunda simülasyon ilerlemez; renderer çalışmaya devam eder.
      if (view.godMode.active) {
        // Oyun dt=0 alır; serbest kamera/dönüş gerçek render dt'siyle ilerler.
        accumulator = 0;
        game.update(0);
        view.godMode.update(dt, {
          forward: pressed('KeyW') - pressed('KeyS'),
          right: pressed('KeyD') - pressed('KeyA'),
          up: pressed('KeyE') - pressed('KeyQ'),
          fast: pressed('ShiftLeft', 'ShiftRight') === 1,
        }, game);
        if (!view.godMode.active) { keys.clear(); stopDragging(); }
      } else if (game.state === 'playing') {
        accumulator += dt;
        const input = {
          x: pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft'),
          y: pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown'),
          throttle: pressed('ShiftLeft', 'ShiftRight') - pressed('ControlLeft', 'ControlRight'),
          fire: keys.has('Space'),
        };
        while (accumulator >= C.fixedStep) {
          // Intro sırasında gemi/asteroidler bekler; kamera oyun zamanından önce açılır.
          if (!view.cameraRig.isIntro) game.update(C.fixedStep, input);
          view.cameraRig.update(C.fixedStep, game.ship);
          accumulator -= C.fixedStep;
        }
      } else accumulator = 0;
      view.sync();
      updateHUD();
      view.renderer.render(view.scene, view.camera);
    });
    // Salt okunur tanılama: tarayıcı testi renderer ve simülasyonu değiştiremez.
    window.spaceRacer = Object.freeze({ snapshot: () => ({
      state: game.state, time: game.time, lives: game.lives, score: game.score,
      distance: game.distance, speed: game.speed, ship: { ...game.ship },
      asteroidCount: game.asteroids.filter(a => a.active).length,
      bolts: game.bolts.length, invulnerable: game.invulnerable,
      renderer: view.renderer.isWebGPURenderer,
      backend: view.renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2 fallback',
      frames: view.renderer.info.render.calls,
      gpuTextures: view.renderer.info.memory.textures,
      textures: Object.values(view.textures).map(t => ({ name: t.name, colorSpace: t.colorSpace,
        size: t.image.width, height: t.image.height, mipmaps: t.generateMipmaps, minFilter: t.minFilter })),
      skyCameraDistance: view.sky.position.distanceTo(view.camera.position),
      planetRotation: view.planet.rotation.y,
      camera: view.cameraRig.snapshot(),
      god: view.godMode.snapshot(),
      // Testler bütün oyun verisinin donduğunu aynı kayıt üzerinden doğrular.
      simulation: JSON.stringify({ time: game.time, ship: game.ship, lives: game.lives, score: game.score,
        speed: game.speed, cooldown: game.cooldown, invulnerable: game.invulnerable,
        asteroids: game.asteroids, bolts: game.bolts, flashes: game.flashes }),
    }) });
  } catch (error) {
    console.error(error);
    $('title').textContent = 'Görüntü başlatılamadı';
    $('message').textContent = 'Güncel Chrome veya Edge ile localhost üzerinden aç. Ayrıntı için tarayıcı konsoluna bak.';
    $('action').textContent = 'Renderer başlatılamadı';
  }
}
boot();
