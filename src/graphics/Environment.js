import { PMREMGenerator } from 'three/webgpu';
import { EFFECTS } from '../config.js';

// Environment mapping: gökyüzü texture'ı PMREM ile "ön-filtrelenmiş" bir yansıma
// haritasına çevrilir (pürüzlü yüzeyler için bulanık mip seviyeleri). Bir kez üretilir.
export function createEnvironment(renderer, skyTexture) {
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromEquirectangular(skyTexture);
  generator.dispose();
  return target;
}

// Geminin bütün parçalarına (alev hariç) yansıma haritasını bağla.
export function applyEnvironment(shipRoot, environmentTexture) {
  shipRoot.traverse(object => {
    if (!object.isMesh || object.name === 'animated-flame') return;
    object.material.envMap = environmentTexture;
    // Uzay atlası çok karanlık; yansıma görünsün diye yüksek yoğunluk.
    object.material.envMapIntensity = EFFECTS.environmentIntensity;
    object.material.needsUpdate = true;
  });
}
