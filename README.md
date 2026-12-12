# CS405 Project 2 — Space Racer

A 3D space race: fly the ship to the planet and shoot the asteroids on the way with the laser. Three.js version **exactly `0.187.0`**, renderer `WebGPURenderer`, shaders in TSL.

**GitHub:** https://github.com/keremSU/CS405_Space_Racer-HW2

## Running

Node.js 22.12+ is recommended. In this folder:

```sh
npm install
npm run dev
```

Open the localhost address printed in the terminal in a recent Chrome or Edge. Press the Start button or Enter. If the renderer cannot start, an explanation appears on screen. When WebGPU is not available, WebGPURenderer falls back to its own WebGL2 backend; the classic WebGLRenderer is not used.

```sh
npm test
npm run build
```

`npm test` checks the math and the game rules without a graphics card (collision, Bézier, God mode, textures, particles).

## Settings

Gameplay, colour, light, camera and effect settings are in `src/config.js`. The measurements of the ship and asteroid geometry and small animation values stay where they belong, in `src/scene.js`. UI colours are the `:root` variables at the top of `src/style.css`.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Steer left-right and up-down |
| Shift / Ctrl | Speed up / slow down; when released the speed stays at its current value |
| Space | Laser with a limited fire rate |
| C | Chase / cockpit view; 1.2-second Bézier transition |
| G | Enter God mode / start the 1.4-second Bézier return |
| P | Pause / resume |
| R | Restart without reloading the page |
| Enter | Press the button of the start, pause and result screens |

If the tab is hidden or the window loses focus, the game pauses and held keys are cleared. Use P or the button to continue.

In God mode, hold the left mouse button and drag to look; WASD moves forward/back and sideways along the view direction, Q/E move down/up along the world axis. Shift moves faster. Meanwhile the game, lasers, asteroids, effect lifetimes and the invulnerability timer are frozen. The race does not resume until the return started with G is finished. If God mode was entered while paused, the game is still paused after the return. P/C and firing do not change the game in God mode; R restarts at any stage. Pressing G again during the return animation is ignored. On focus loss the free camera inputs are cleared too; it does not move by itself.

After Start or R, a 3.2-second camera intro plays. During it the race clock, the ship and the asteroids wait; then normal flight begins. P also stops the intro and camera transitions. C does nothing during the intro, while paused and on the result screens. In flight, C can be pressed again before a transition ends; the transition reverses from the current position. The God mode return is a two-piece Bézier curve with a C¹ joint.

## Game rules

The ship moves along -Z by itself. The planet, visible from the start, is at (0, 0, -6000) with radius 60. Getting within 90 units of its centre wins. Normal speed is 50; minimum 40, maximum 80 units/s. A straight, unobstructed flight takes about 118 seconds at normal speed and about 74–148 seconds at the speed limits. The steering corridor is ±26 in x and ±16 in y. Everything moves with speed × dt; the game behaves the same at 60 Hz and 144 Hz.

The 60 asteroids differ in size, scale, colour and starting orientation. They tumble; a third of them drift sideways. The starting layout comes from a fixed seed so tests are repeatable. The first asteroid is in front of the ship so firing and damage can be tried.

Each laser bolt destroys the single nearest asteroid it hits and gives one point. The path the bolt travels in a frame is tested as a line segment against the asteroid sphere, so a fast bolt cannot skip through an asteroid. A ship collision destroys the asteroid and costs a life; it gives no points. Then there are two seconds of invulnerability with blinking. An explosion is 28 particles that spread out and fade in 0.9 seconds. Laser kills give warm yellow/orange particles, ship collisions redder ones. Pause and God mode freeze the particles too.

## Technique table

| Technique | Code (file / function) | Where it shows in the game |
| --- | --- | --- |
| G1 movement and speed limits | `src/game.js` / `SpaceGame.update` | The ship always moves forward; steer with WASD, speed 40–80 with Shift/Ctrl (Speed in the HUD) |
| G2 planet, finish sphere, duration | `src/config.js`, `src/game.js` / `distance`, `update` | The planet is visible ahead from the start and grows as you approach; win screen at 90 units |
| G3 asteroids | `src/game.js` / `reset`, `update`; `src/scene.js` / `buildAsteroids` | 60 asteroids with different size, colour and spin; a third of them drift sideways |
| G4 laser and kill feedback | `src/game.js` / `update`, `destroy`; `src/collision.js` | Laser with Space; the hit asteroid explodes into particles, the score goes up |
| G5 lives and invulnerability | `src/game.js` / `update`; `src/scene.js` / `sync` | On a collision a heart disappears from the HUD and the ship blinks for two seconds |
| G6–G7 score and HUD | `src/main.js` / `updateHUD`; `index.html` / `#hud` | Lives, score, distance and speed always at the top left; the score also on the result screens |
| G8 states | `src/game.js`, `src/main.js`, `src/cameras/GodMode.js` | Start screen, pause with P, God mode with G, game over / win, restart with R |
| S1 scene graph | `src/scene.js` / `createShip`, `sync` | Ship: root → wing → engine → animated-flame; the engine flames flicker |
| S2 Bézier cameras | `src/cameras/bezier.js`; `src/cameras/CameraRig.js` / `update`, `toggleView` | Two-piece C¹ intro flight at the start, chase camera in flight, cockpit transition in the ship's local frame with C |
| S3 lighting | `src/scene.js` / `SceneView` | Directional star light and PBR; the right half of the planet is lit, the left half is dark |
| S4 God mode | `src/cameras/FreeCamera.js`; `src/cameras/GodMode.js`; `src/main.js` / `frame` | G freezes the game while rendering continues; free camera with mouse + WASD + Q/E; two-piece C¹ Bézier return with G |
| T1 UVs and colour space | `src/textures.js` / `createTextureSet`, `makeTexture`; `src/scene.js` / `createShip`, `createAsteroidMaterial` | Ship panels and asteroid rock texture; colour maps are sRGB, data maps are linear |
| T2 spherical mapping | `src/spherical.js` / `sphericalUV`, `sphericalSample`, `createPlanetMaterial` | Continent/ocean atlas on the spinning planet; object-space TSL UVs, derivative choice with `fract(u + 0.5)` at the seam, no seam line |
| T3 sky texture | `src/space-textures.js` / `createSpaceTextureSet`; `src/spherical.js` / `createSkyMaterial` | Stars and nebula in the background; a sky sphere that follows the camera, drawn from the inside, depthWrite off |
| T4 normal map | `src/textures.js` / `normalPixels`; `src/scene.js` | Ship panel lines and asteroid surface roughness change with the light |
| T5 mipmaps | `src/textures.js` / `makeTexture` | Distant asteroids and the planet show no shimmering; enabled on 10 textures, 11 levels on the planet atlas, 12 on the sky atlas, trilinear filtering |
| T6 data/emissive texture | `src/scene.js` / `createShip`, `createAsteroidMaterial`; `src/spherical.js` / `createPlanetMaterial` | Roughness maps on the ship, asteroids and planet; emissive texture with TSL on the engine flame |
| Environment mapping | `src/graphics/Environment.js` / `createEnvironment`, `applyEnvironment` | Sky reflection on the ship hull and cockpit glass (PMREM from the sky atlas) |
| Multi-pass post-processing | `src/graphics/BloomEffect.js`; `src/scene.js` / `render` | Bloom on engine flames, lasers and explosions: scene pass, brightness threshold, blur, combine |
| Particle effects | `src/particles.js` / `sampleParticle`; `src/graphics/ParticleView.js` | 3D particles that fly out of a hit or crashed asteroid, shrink and fade; one `InstancedMesh` |

## Reading order of the code

1. `src/config.js`: gameplay, colour, light, camera and effect settings.
2. `src/collision.js`: our own sphere/segment intersection math.
3. `src/game.js`: state and rules, independent of the renderer.
4. `src/scene.js`: model hierarchy, lighting, mapping state to GPU drawing.
5. `src/textures.js`: procedurally generated texels, colour spaces, normal generation and filtering.
6. `src/space-textures.js`, `src/spherical.js`: equirectangular atlases, TSL UVs and the seam fix.
7. `src/cameras/bezier.js`: four-point curve and velocity.
8. `src/cameras/CameraRig.js`: intro, chase and view transition states.
9. `src/cameras/FreeCamera.js`: view direction from mouse angles and free movement with speed × dt.
10. `src/cameras/GodMode.js`: freezing the game, saving the camera state and the Bézier return.
11. `src/particles.js`, `src/graphics/ParticleView.js`: explosion math and the shared drawing pool.
12. `src/graphics/Environment.js`, `src/graphics/BloomEffect.js`: environment reflection and render passes.
13. `src/main.js`: keys, mouse events, the main loop advancing with speed × dt, and the HUD.

## Sources, reuse and individual work

No Week 9 or lab code was reused. Geometry is built from Three.js primitives; there are no external models, textures, fonts or downloaded images. Textures are generated in code on the CPU at startup and sampled through UVs as real DataTextures; surface colour is not faked with a fixed pattern inside the shader. `three` is MIT licensed; its licence is in `node_modules/three/LICENSE`.

| Asset | Source | Licence / use |
| --- | --- | --- |
| Ship panel colour/normal/roughness | `src/textures.js` / `createTextureSet`, `normalPixels` | Generated in code for this project; no third-party asset |
| Asteroid colour/normal/roughness | `src/textures.js` / `rockHeight`, `createTextureSet`, `normalPixels` | Generated in code for this project; no third-party asset |
| Engine emissive | `src/textures.js` / `createTextureSet` | Generated in code for this project; no third-party asset |
| Planet colour and roughness | `src/space-textures.js` / `planetSurface`, `createSpaceTextureSet` | Generated in code for this project; no real Earth imagery or external atlas |
| Star and nebula sky atlas | `src/space-textures.js` / `createSpaceTextureSet` | Generated in code with a fixed seed; no third-party asset |
| Reflection map | Three.js `PMREMGenerator` output from the same sky atlas | No new external asset; derived on the GPU |
| Geometry and favicon | `src/scene.js`, `public/favicon.svg` | Primitive and SVG shapes; no external model/image |

API references: [WebGPURenderer](https://threejs.org/docs/pages/WebGPURenderer.html), [DataTexture](https://threejs.org/docs/pages/DataTexture.html), [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html), [TSL](https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language). These are API references; they are not presented as Week 9 reuse.

The bloom blur kernel is Three.js's official MIT-licensed add-on `three/addons/tsl/display/BloomNode.js`. The project code sets up the scene pass, the parameters and the final combine; it does not claim the blur kernel was written from scratch. PMREM is also used from Three.js's WebGPU build. Particle position/lifetime and collision math are in the project code.

AI use: ChatGPT was used for debugging and learning.
