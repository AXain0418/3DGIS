import './style.css';
import { MapManager } from './map/MapManager';
import { UIManager } from './ui/UIManager';
import { KmzProcessor } from './kmz/KmzProcessor';

async function bootstrap() {
  const mapManager = new MapManager('cesiumContainer');
  const kmzProcessor = new KmzProcessor(mapManager);
  const uiManager = new UIManager(mapManager, kmzProcessor);

  await mapManager.initialize();
  uiManager.initialize();
}

bootstrap();
