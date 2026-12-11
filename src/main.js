import './style.css';
import { SpaceGame } from './game.js';
import { SceneView } from './scene.js';

const game = new SpaceGame();
const keys = new Set();   // şu an basılı tuşlar
const $ = id => document.getElementById(id);
let view;
let ready = false;
let previousTime;
let dragging = false;     // God mode'da fare sürükleniyor mu

// ---------------------------------------------------------------- HUD
function updateHUD() {
  $('lives').textContent = '♥'.repeat(game.lives);
  $('score').textContent = game.score;
  $('distance').textContent = Math.ceil(game.distance);
  $('speed').textContent = Math.round(game.speed);

  // Başlangıç, duraklama ve sonuç ekranı: [başlık, mesaj, düğme]
  const screen = {
    start: ['Space Racer', 'Asteroidleri vur ya da kaç. Canların bitmeden gezegene ulaş.', 'Başlat'],
    paused: ['Duraklatıldı', 'Devam etmek için P.', 'Devam et'],
    gameover: ['Oyun bitti', `Skor: ${game.score}`, 'Yeniden başlat'],
    win: ['Gezegene ulaştın!', `Skor: ${game.score}`, 'Yeniden başlat'],
  }[game.state];
  $('overlay').classList.toggle('hidden', !screen);
  if (screen) {
    $('title').textContent = screen[0];
    $('message').textContent = screen[1];
    $('action').textContent = screen[2];
    $('controls').style.display = game.state === 'start' ? '' : 'none';
  }

  let hint = '';
  if (view.godMode.mode === 'free') hint = 'God mode — fareyle sürükle: bak · WASD: hareket · Q/E: aşağı/yukarı · G: geri dön';
  else if (view.godMode.mode === 'returning') hint = 'Oyun kamerasına dönülüyor…';
  $('hint').textContent = hint;
}

// ---------------------------------------------------------------- Oyun durumları
function restart() {
  view.godMode.reset();
  game.restart();
  keys.clear();
  view.buildAsteroids();
  view.cameraRig.beginIntro(game.ship);
}

function action() {
  if (!ready) return;
  if (game.state === 'start') { game.start(); view.cameraRig.beginIntro(game.ship); }
  else if (game.state === 'paused') game.togglePause();
  else if (game.state === 'win' || game.state === 'gameover') restart();
  $('action').blur();
}
$('action').addEventListener('click', action);

// Dönüş sürerken G'ye basmak hiçbir şey yapmaz.
function toggleGodMode() {
  if (view.godMode.mode === 'free') view.godMode.beginReturn();
  else if (view.godMode.mode === 'off') view.godMode.enter(game, view.cameraRig);
  keys.clear();
}

// ---------------------------------------------------------------- Klavye
const gameKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Space', 'Enter'];

window.addEventListener('keydown', e => {
  if (gameKeys.includes(e.code)) e.preventDefault(); // Space sayfayı kaydırmasın
  if (!ready) return;
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyP') game.togglePause();
  if (e.code === 'KeyR') restart();
  if (e.code === 'KeyC' && game.state === 'playing') view.cameraRig.toggleView(game.ship);
  if (e.code === 'KeyG') toggleGodMode();
  if (e.code === 'Enter') action();
});
window.addEventListener('keyup', e => keys.delete(e.code));

// Pencere odağı kaybolursa veya sekme gizlenirse tuşlar "basılı" kalmasın; oyun duraklasın.
function loseFocus() {
  keys.clear();
  dragging = false;
  if (game.state === 'playing') game.togglePause();
}
window.addEventListener('blur', loseFocus);
document.addEventListener('visibilitychange', () => { if (document.hidden) loseFocus(); });

const pressed = (...codes) => (codes.some(c => keys.has(c)) ? 1 : 0);

// ---------------------------------------------------------------- Fare (yalnız God mode)
function connectMouse(canvas) {
  canvas.addEventListener('mousedown', () => { dragging = view.godMode.mode === 'free'; });
  window.addEventListener('mouseup', () => { dragging = false; });
  window.addEventListener('mousemove', e => {
    if (dragging) view.godMode.look(e.movementX, e.movementY);
  });
}

// ---------------------------------------------------------------- Ana döngü
function frame(timestamp) {
  // dt: önceki kareden bu yana geçen saniye. Her hareket hız × dt ile ilerler,
  // böylece 60 Hz ve 144 Hz ekranda oyun aynı hızda akar. Sekme arka plandayken
  // büyük bir sıçrama olmasın diye dt 0.05 s ile sınırlanır.
  const dt = previousTime === undefined ? 0 : Math.min((timestamp - previousTime) / 1000, 0.05);
  previousTime = timestamp;

  if (view.godMode.active) {
    // God mode: oyun donmuş (state = 'god', game.update hiçbir şey yapmaz).
    // Yalnız serbest kamera gerçek dt ile hareket eder.
    view.godMode.update(dt, {
      forward: pressed('KeyW') - pressed('KeyS'),
      right: pressed('KeyD') - pressed('KeyA'),
      up: pressed('KeyE') - pressed('KeyQ'),
      fast: pressed('ShiftLeft', 'ShiftRight') === 1,
    }, game);
  } else if (game.state === 'playing') {
    const input = {
      x: pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft'),
      y: pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown'),
      throttle: pressed('ShiftLeft', 'ShiftRight') - pressed('ControlLeft', 'ControlRight'),
      fire: keys.has('Space'),
    };
    // Açılış uçuşunda gemi ve asteroidler bekler, yalnız kamera hareket eder.
    if (!view.cameraRig.isIntro) game.update(dt, input);
    view.cameraRig.update(dt, game.ship);
  }
  // Pause'da hiçbir şey güncellenmez ama sahne çizilmeye devam eder.
  view.sync();
  updateHUD();
  view.render();
}

async function boot() {
  try {
    view = new SceneView($('viewport'), game);
    await view.renderer.init();
    view.setupGraphics();
    connectMouse(view.renderer.domElement);
    ready = true;
    $('action').disabled = false;
    view.renderer.setAnimationLoop(frame);
  } catch (error) {
    console.error(error);
    $('title').textContent = 'Görüntü başlatılamadı';
    $('message').textContent = 'Güncel Chrome veya Edge ile aç; ayrıntı tarayıcı konsolunda.';
  }
}
boot();
