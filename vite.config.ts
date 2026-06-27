import { defineConfig } from 'vite';
import cesium from 'vite-plugin-cesium';

export default defineConfig({
  base: './', // 確保 vite-plugin-cesium 正確產生相對路徑，避免重複路徑問題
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
