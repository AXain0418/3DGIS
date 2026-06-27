import './style.css';
import { MapManager } from './map/MapManager';
import { UIManager } from './ui/UIManager';
import { KmzProcessor } from './kmz/KmzProcessor';

async function bootstrap() {
  try {
    const mapManager = new MapManager('cesiumContainer');
    const kmzProcessor = new KmzProcessor(mapManager);
    const uiManager = new UIManager(mapManager, kmzProcessor);

    await mapManager.initialize();
    uiManager.initialize();
  } catch (error: any) {
    console.error('Initialization error:', error);
    alert('系統初始化失敗：' + error.message);
  } finally {
    const mask = document.getElementById('loadingMask');
    if (mask) mask.classList.add('hidden');
  }
}

bootstrap();
