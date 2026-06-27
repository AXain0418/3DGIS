import { defineConfig } from 'vite';
import cesium from 'vite-plugin-cesium';

export default defineConfig({
  base: '/3DGIS/', // 確保路徑完全對應 GitHub Pages 倉庫名稱
  server: {
    port: 3000,
    open: true
  },
  resolve: {
    alias: {
      // 確保 Three.js 可以正確載入範例中的 Loaders 和 Exporters
      'three/examples/jsm': 'three/examples/jsm'
    }
  },
  plugins: [cesium()]
});
