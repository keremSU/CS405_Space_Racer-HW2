import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { checkGodMode } from './god-browser.js';

// Ayrı Chrome profiliyle localhost üzerinde gerçek renderer + klavye testi.
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverOutput = '';
server.stdout.on('data', data => { serverOutput += data; });
server.stderr.on('data', data => { serverOutput += data; });
let browser;
try {
  await Promise.race([
    new Promise((resolve, reject) => {
      const check = setInterval(() => {
        if (serverOutput.includes('http://127.0.0.1:4173')) { clearInterval(check); resolve(); }
        else if (server.exitCode !== null) { clearInterval(check); reject(new Error(serverOutput)); }
      }, 50);
      setTimeout(() => { clearInterval(check); reject(new Error(`Vite start timeout: ${serverOutput}`)); }, 15000).unref();
    }),
  ]);
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [], warnings = [];
  page.on('response', response => { if (response.status() >= 400) console.log('HTTP failure:', response.status(), response.url()); });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`${message.text()} (${message.location().url})`);
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.goto('http://127.0.0.1:4173');
  await page.waitForFunction(() => window.spaceRacer, null, { timeout: 30000 });
  const snap = () => page.evaluate(() => window.spaceRacer.snapshot());
  const start = await snap();
  assert.equal(start.state, 'start'); assert.equal(start.asteroidCount, 60); assert.equal(start.renderer, true);
  assert.equal(start.textures.length, 10);
  assert.ok(start.textures.every(t => t.mipmaps));
  assert.equal(start.skyCameraDistance, 0);
  assert.equal(start.textures.find(t => t.name === 'planet-equirect-color').size, 1024);
  assert.equal(start.textures.find(t => t.name === 'sky-equirect-color').size, 2048);
  await mkdir('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/start.png' });
  await page.getByRole('button', { name: 'Uçuşu başlat' }).click();
  await page.waitForFunction(() => window.spaceRacer.snapshot().camera.introTime > 0.5);
  const intro = await snap();
  assert.equal(intro.camera.phase, 'intro'); assert.equal(intro.time, 0); assert.equal(intro.distance, 6000);
  await page.screenshot({ path: 'test-results/intro.png' });
  await page.keyboard.press('KeyP');
  const pausedIntro = await snap(); await page.waitForTimeout(250);
  assert.deepEqual((await snap()).camera, pausedIntro.camera);
  await page.keyboard.press('KeyP');
  await page.keyboard.down('Space');
  await page.waitForFunction(() => window.spaceRacer.snapshot().score >= 1, null, { timeout: 10000 });
  await page.keyboard.up('Space');
  assert.equal((await snap()).lives, 3);
  await page.screenshot({ path: 'test-results/playing.png' });
  const godChecks = await checkGodMode(page);
  await page.keyboard.press('KeyP');
  await page.waitForFunction(() => window.spaceRacer.snapshot().state === 'paused');
  const paused = await snap();
  await page.waitForTimeout(400); // Simülasyon donarken render sayacının ilerlediğini ölç.
  const stillPaused = await snap();
  assert.equal(stillPaused.time, paused.time); assert.equal(stillPaused.distance, paused.distance);
  assert.equal(stillPaused.bolts, paused.bolts); assert.ok(stillPaused.frames > paused.frames);
  assert.equal(stillPaused.planetRotation, paused.planetRotation);
  assert.deepEqual(stillPaused.camera, paused.camera);
  await page.getByRole('button', { name: 'Devam et' }).click();
  await page.keyboard.down('KeyD');
  await page.waitForFunction(x => window.spaceRacer.snapshot().ship.x > x + 2, paused.ship.x);
  await page.keyboard.up('KeyD');
  await page.keyboard.down('Shift');
  await page.waitForFunction(() => window.spaceRacer.snapshot().speed > 52);
  await page.keyboard.up('Shift');
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => window.spaceRacer.snapshot().camera.transitionTime > 0.2 && window.spaceRacer.snapshot().camera.phase === 'transition');
  await page.keyboard.down('KeyD'); await page.keyboard.down('KeyW');
  await page.waitForFunction(t => window.spaceRacer.snapshot().time > t + 0.2, (await snap()).time);
  await page.keyboard.up('KeyD'); await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyP');
  const pausedTransition = await snap();
  await page.keyboard.press('KeyC'); await page.waitForTimeout(250);
  assert.deepEqual((await snap()).camera, pausedTransition.camera, 'pause must freeze transition; C while paused is ignored');
  await page.keyboard.press('KeyP');
  await page.waitForFunction(() => { const s = window.spaceRacer.snapshot(); return s.camera.view === 'cockpit' && s.camera.phase === 'follow'; });
  const cockpit = await snap();
  assert.ok(Math.abs(cockpit.camera.position.x - cockpit.ship.x) < 1e-6);
  assert.ok(Math.abs(cockpit.camera.position.y - cockpit.ship.y - 0.85) < 1e-6);
  assert.ok(Math.abs(cockpit.camera.position.z - cockpit.ship.z + 1.4) < 1e-6);
  await page.screenshot({ path: 'test-results/cockpit.png' });
  // Geçiş bitmeden C'yi yeniden basmak konumdan başlayarak tersine dönebilmeli.
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => window.spaceRacer.snapshot().camera.phase === 'transition' && window.spaceRacer.snapshot().camera.transitionTime > 0.2);
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => window.spaceRacer.snapshot().camera.view === 'cockpit' && window.spaceRacer.snapshot().camera.phase === 'follow');
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => window.spaceRacer.snapshot().camera.view === 'chase' && window.spaceRacer.snapshot().camera.phase === 'follow');
  await page.screenshot({ path: 'test-results/chase.png' });
  await page.keyboard.press('KeyG');
  await page.waitForFunction(() => window.spaceRacer.snapshot().god.mode === 'free');
  await page.keyboard.press('KeyR');
  await page.waitForFunction(() => window.spaceRacer.snapshot().score === 0 && window.spaceRacer.snapshot().lives === 3 && window.spaceRacer.snapshot().distance > 5950);
  assert.equal((await snap()).god.mode, 'off');
  assert.equal(await page.locator('canvas').evaluate(c => c.style.cursor), 'default');
  await page.waitForFunction(() => window.spaceRacer.snapshot().lives === 2, null, { timeout: 10000 });
  assert.ok((await snap()).invulnerable > 0);
  assert.equal((await snap()).camera.view, 'chase');
  await page.screenshot({ path: 'test-results/collision.png' });
  await page.keyboard.press('KeyP');
  // Restart boyunca aynı texture seti kullanılmalı; GPU texture sayısı büyümemeli.
  let textureCount;
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('KeyR'); await page.keyboard.press('KeyP');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const currentCount = (await snap()).gpuTextures;
    if (textureCount === undefined) textureCount = currentCount;
    assert.equal(currentCount, textureCount, 'restarts must not leak textures');
    assert.equal((await snap()).skyCameraDistance, 0);
  }
  await page.setViewportSize({ width: 650, height: 800 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.screenshot({ path: 'test-results/narrow.png' });
  const bounds = await page.locator('canvas').boundingBox();
  assert.equal(bounds.width, 650); assert.equal(bounds.height, 800);
  const hudBounds = await page.locator('#hud').boundingBox();
  const overlayBounds = await page.locator('#overlay').boundingBox();
  assert.ok(hudBounds.y + hudBounds.height < overlayBounds.y, 'HUD must remain above pause overlay');
  await page.setViewportSize({ width: 650, height: 400 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const shortHud = await page.locator('#hud').boundingBox();
  const shortPanel = await page.locator('#overlay').boundingBox();
  assert.ok(shortPanel.y > shortHud.y + shortHud.height, 'short-window panel must not cover HUD');
  await page.locator('#action').scrollIntoViewIfNeeded();
  const shortButton = await page.locator('#action').boundingBox();
  assert.ok(shortButton.y >= shortPanel.y && shortButton.y + shortButton.height <= shortPanel.y + shortPanel.height);
  await page.screenshot({ path: 'test-results/short-window.png' });
  await page.setViewportSize({ width: 1400, height: 860 });
  await page.goto('http://127.0.0.1:4173/tests/fixtures/textures.html');
  await page.waitForFunction(() => window.textureLab, null, { timeout: 30000 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.screenshot({ path: 'test-results/textures.png' });
  const textureLab = await page.evaluate(() => window.textureLab.results);
  if (start.backend === 'WebGPU') {
    for (let i = 0; i < 7; i++) assert.ok(textureLab.some(r => r.levels[i] === 9), `texture ${i} must have GPU mip levels 256 through 1`);
  }
  const spaceLabs = [];
  for (const suffix of ['', '?webgl']) {
    await page.goto(`http://127.0.0.1:4173/tests/fixtures/space.html${suffix}`);
    await page.waitForFunction(() => window.spaceLab, null, { timeout: 30000 });
    await page.screenshot({ path: `test-results/space${suffix ? '-webgl' : ''}.png`, fullPage: true });
    const spaceLab = await page.evaluate(() => window.spaceLab);
    spaceLabs.push(spaceLab);
    if (suffix) assert.equal(spaceLab.backend, 'WebGL2');
    assert.equal(spaceLab.noUVAttribute, true);
    assert.ok(spaceLab.coRotationMeanError < 0.5, 'texture must remain fixed to the rotating planet');
    assert.ok(spaceLab.skyTranslationMeanError < 0.5, 'camera-centred sky must not gain parallax');
    assert.ok(spaceLab.foregroundCenter[0] > 240 && spaceLab.foregroundCenter[1] < 5, 'sky must not cover foreground geometry');
    assert.ok(spaceLab.seamFixed > 235, 'analytic gradients must preserve the bright seam texels');
    assert.ok(spaceLab.seamImplicit < 220, 'control case must reproduce incorrect mip selection');
    if (spaceLab.backend === 'WebGPU') assert.deepEqual(spaceLab.mipLevels, { planetColor: 11, planetRoughness: 11, skyColor: 12 });
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
  const result = { checks: ['start and 60 asteroids', 'WebGPURenderer', 'intro freezes race and pauses correctly', 'laser score', 'three lives', 'God mode input and full simulation freeze', 'God mode return and pause restore', 'restart exits God mode', 'pause freezes simulation and camera while rendering', 'steering', 'speed change', 'moving-ship cockpit transition', 'transition pause and rapid reversal', 'return to chase', 'restart resets camera', 'collision costs one life and starts invulnerability', 'resize', '10 textures and GPU mip chains', 'restart texture memory stable', 'material comparison rendered', 'object-space mapping without UV attribute', 'longitude seam GPU regression', 'sky translation and depth', 'space shader WebGL2 fallback', 'no browser errors'], backend: start.backend, textureCount, godChecks, textureLab, spaceLabs, errors, warnings };
  await writeFile('test-results/browser.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser?.close();
  server.kill();
}
