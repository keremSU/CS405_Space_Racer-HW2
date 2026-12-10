import { InstancedMesh, IcosahedronGeometry, MeshBasicNodeMaterial, Matrix4, Color } from 'three/webgpu';
import { PARTICLES_PER_EXPLOSION, sampleParticle } from '../particles.js';

const MAX_EXPLOSIONS = 8;

// Bütün parçacıklar tek bir InstancedMesh ile, tek draw call'da çizilir.
// Her instance kendi matrisini (konum + boyut) ve rengini taşır.
export class ParticleView {
  constructor(scene) {
    this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 0),
      new MeshBasicNodeMaterial(), PARTICLES_PER_EXPLOSION * MAX_EXPLOSIONS);
    this.mesh.setColorAt(0, new Color(1, 1, 1)); // instanceColor tamponunu oluşturur
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.matrix = new Matrix4();
    this.color = new Color();
    scene.add(this.mesh);
  }

  sync(explosions) {
    let count = 0;
    for (const explosion of explosions.slice(-MAX_EXPLOSIONS)) {
      for (let i = 0; i < PARTICLES_PER_EXPLOSION; i++) {
        const p = sampleParticle(explosion, i);
        this.matrix.makeScale(p.size, p.size, p.size);
        this.matrix.setPosition(p.x, p.y, p.z);
        this.mesh.setMatrixAt(count, this.matrix);
        this.mesh.setColorAt(count, this.color.setRGB(p.red, p.green, p.blue));
        count++;
      }
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}
