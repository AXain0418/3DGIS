import { defineConfig } from 'vite';
import cesium from 'vite-plugin-cesium';

export default defineConfig({
  base: './', // 確保打包後的資源路徑使用相對路徑，相容 GitHub Pages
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
