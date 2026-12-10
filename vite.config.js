// Three.js ve eklentisi aynı ön pakette hazırlanır; çift Three.js yüklenmez.
export default {
  resolve: { dedupe: ['three'] },
  optimizeDeps: {
    include: ['three/webgpu', 'three/tsl', 'three/addons/tsl/display/BloomNode.js'],
  },
};
