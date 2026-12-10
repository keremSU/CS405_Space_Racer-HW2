import { RenderPipeline } from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { EFFECTS } from '../config.js';

// Çok geçişli (multi-pass) render:
//  1. pass(): sahne ekrana değil bir render target'a (HDR texture) çizilir.
//  2. bloom(): eşikten parlak pikseller alınır, birkaç küçültülmüş texture'da bulanıklaştırılır.
//  3. Son geçiş: sahne + parıltı toplanıp ekrana yazılır.
// HUD HTML olduğu için bu işlemden etkilenmez.
export class BloomEffect {
  constructor(renderer, scene, camera) {
    const scenePass = pass(scene, camera);
    const sceneColor = scenePass.getTextureNode('output');
    this.glow = bloom(sceneColor, EFFECTS.bloomStrength, EFFECTS.bloomRadius, EFFECTS.bloomThreshold);
    this.pipeline = new RenderPipeline(renderer);
    this.pipeline.outputNode = sceneColor.add(this.glow);
  }

  render() { this.pipeline.render(); }
}
