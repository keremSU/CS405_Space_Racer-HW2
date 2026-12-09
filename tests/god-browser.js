import assert from 'node:assert/strict';

// Gerçek fare/klavye olayları; oyun verisini değiştiren test kancası yok.
export async function checkGodMode(page) {
  const snapshot = () => page.evaluate(() => window.spaceRacer.snapshot());
  await page.keyboard.press('KeyG');
  await page.waitForFunction(() => window.spaceRacer.snapshot().god.mode === 'free');
  const frozen = await snapshot();
  assert.equal(frozen.state, 'god');
  assert.equal(await page.locator('#overlay').isVisible(), false);

  // Fare sürükleme yönü değiştirir; W/A/S/D gemiyi değil kamerayı taşır.
  await page.mouse.move(500, 350); await page.mouse.down();
  await page.mouse.move(680, 290, { steps: 8 }); await page.mouse.up();
  await page.waitForFunction(target => {
    const s = window.spaceRacer.snapshot();
    return Math.abs(s.god.target.x - target.x) > 2;
  }, frozen.god.target);
  const beforeForward = (await snapshot()).god.position;
  await page.keyboard.down('KeyW');
  await page.waitForFunction(position => {
    const p = window.spaceRacer.snapshot().god.position;
    return Math.hypot(p.x - position.x, p.y - position.y, p.z - position.z) > 3;
  }, beforeForward);
  await page.keyboard.up('KeyW');
  const beforeUp = (await snapshot()).god.position.y;
  await page.keyboard.down('KeyE');
  await page.waitForFunction(y => window.spaceRacer.snapshot().god.position.y > y + 2, beforeUp);
  await page.keyboard.up('KeyE');
  const beforeDown = (await snapshot()).god.position.y;
  await page.keyboard.down('KeyQ');
  await page.waitForFunction(y => window.spaceRacer.snapshot().god.position.y < y - 2, beforeDown);
  await page.keyboard.up('KeyQ');
  const beforeFast = (await snapshot()).god.position;
  await page.keyboard.down('Shift'); await page.keyboard.down('KeyD');
  await page.waitForFunction(position => {
    const p = window.spaceRacer.snapshot().god.position;
    return Math.hypot(p.x - position.x, p.y - position.y, p.z - position.z) > 15;
  }, beforeFast);
  await page.keyboard.up('KeyD'); await page.keyboard.up('Shift');
  await page.keyboard.press('Space'); await page.keyboard.press('KeyC'); await page.keyboard.press('KeyP');
  const moved = await snapshot();
  assert.equal(moved.simulation, frozen.simulation, 'all timers, asteroids, bolts, lives and score must freeze');
  assert.deepEqual(moved.camera, frozen.camera);
  assert.equal(moved.skyCameraDistance, 0);
  assert.equal(moved.planetRotation, frozen.planetRotation);
  assert.ok(moved.frames > frozen.frames);
  await page.screenshot({ path: 'test-results/god-mode.png' });

  // Odak kaybı basılı tuşları temizler; kamera kendiliğinden sürüklenmemeli.
  await page.keyboard.down('KeyW');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const stopped = await snapshot(); await page.waitForTimeout(200);
  assert.deepEqual((await snapshot()).god.position, stopped.god.position);
  await page.keyboard.up('KeyW');

  await page.keyboard.press('KeyG');
  await page.waitForFunction(() => window.spaceRacer.snapshot().god.returnTime > 0.2);
  const returning = await snapshot();
  assert.equal(returning.god.mode, 'returning'); assert.equal(returning.simulation, frozen.simulation);
  await page.keyboard.press('KeyG'); // Dönüş sürerken tekrar G yeniden başlatmamalı.
  await page.waitForTimeout(150);
  const stillReturning = await snapshot();
  assert.equal(stillReturning.god.mode, 'returning'); assert.equal(stillReturning.simulation, frozen.simulation);
  await page.screenshot({ path: 'test-results/god-return.png' });
  await page.waitForFunction(() => window.spaceRacer.snapshot().god.mode === 'off');
  assert.equal((await snapshot()).state, 'playing');
  await page.waitForFunction(t => window.spaceRacer.snapshot().time > t, frozen.time);

  // God mode'a P ile duraklatılmışken girildiyse dönüş sonunda hâlâ paused.
  await page.keyboard.press('KeyP');
  const paused = await snapshot();
  await page.keyboard.press('KeyG');
  await page.waitForFunction(() => window.spaceRacer.snapshot().god.mode === 'free');
  await page.keyboard.down('KeyA');
  await page.waitForFunction(position => Math.abs(window.spaceRacer.snapshot().god.position.x - position.x) > 2, paused.camera.position);
  await page.keyboard.up('KeyA'); await page.keyboard.press('KeyG');
  await page.waitForFunction(() => window.spaceRacer.snapshot().god.mode === 'off');
  const returnedPaused = await snapshot();
  assert.equal(returnedPaused.state, 'paused');
  assert.equal(returnedPaused.simulation, paused.simulation);
  assert.deepEqual(returnedPaused.camera, paused.camera);
  assert.equal(await page.locator('#overlay').isVisible(), true);
  await page.keyboard.press('KeyP');
  return { frozenBolts: frozen.bolts, savedView: frozen.camera.view, checks: 'free input, full freeze, focus loss, return and pause restore' };
}
