import JSZip from 'jszip';
import * as THREE from 'three';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import * as Cesium from 'cesium';
import { MapManager } from './MapManager';

export class KmzProcessor {
  constructor(private mapManager: MapManager) {}

  public async processFile(file: File, updateStatus: (msg: string) => void): Promise<void> {
    try {
      updateStatus('解壓縮檔案中...');
      const zip = new JSZip();
      const loadedZip = await zip.loadAsync(file);

      let docKmlFile = null;
      let daeFile = null;
      const textures = new Map<string, string>();

      // 找出 KML 與 DAE 以及材質
      for (const [relativePath, zipEntry] of Object.entries(loadedZip.files)) {
        if (zipEntry.dir) continue;
        if (relativePath.endsWith('.kml')) docKmlFile = zipEntry;
        else if (relativePath.endsWith('.dae')) daeFile = zipEntry;
        else if (relativePath.match(/\.(png|jpg|jpeg|gif)$/i)) {
          const blob = await zipEntry.async('blob');
          textures.set(relativePath.split('/').pop() || relativePath, URL.createObjectURL(blob));
        }
      }

      if (!docKmlFile || !daeFile) {
        throw new Error('KMZ 檔案中找不到 doc.kml 或模型檔案 (.dae)');
      }

      updateStatus('解析 KML 座標中...');
      const kmlText = await docKmlFile.async('text');
      const coords = this.parseKmlCoords(kmlText);

      updateStatus('轉換 3D 模型格式中...');
      const daeText = await daeFile.async('text');
      const gltfBuffer = await this.convertDaeToGltf(daeText, textures);

      updateStatus('渲染模型中...');
      await this.renderModelToCesium(gltfBuffer, coords);

      // 清理記憶體
      textures.forEach(url => URL.revokeObjectURL(url));

    } catch (err: any) {
      console.error(err);
      throw new Error(`KMZ 轉檔失敗: ${err.message}`);
    }
  }

  private parseKmlCoords(kmlText: string) {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(kmlText, 'text/xml');
    
    // 基本解析邏輯，實際可能需要適應不同產製工具的 KML 結構
    const longitudeNode = xmlDoc.getElementsByTagName('longitude')[0];
    const latitudeNode = xmlDoc.getElementsByTagName('latitude')[0];
    const altitudeNode = xmlDoc.getElementsByTagName('altitude')[0];
    const headingNode = xmlDoc.getElementsByTagName('heading')[0];

    return {
      longitude: longitudeNode ? parseFloat(longitudeNode.textContent || '0') : 121.5,
      latitude: latitudeNode ? parseFloat(latitudeNode.textContent || '0') : 25.0,
      altitude: altitudeNode ? parseFloat(altitudeNode.textContent || '0') : 0,
      heading: headingNode ? parseFloat(headingNode.textContent || '0') : 0
    };
  }

  private async convertDaeToGltf(daeText: string, textures: Map<string, string>): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      // 替換 DAE 文字中的貼圖路徑為 Blob URL
      let processedDae = daeText;
      textures.forEach((url, filename) => {
        const regex = new RegExp(`>.*?${filename}<`, 'gi');
        processedDae = processedDae.replace(regex, `>${url}<`);
      });

      const loadingManager = new THREE.LoadingManager();
      const loader = new ColladaLoader(loadingManager);
      
      try {
        const collada = loader.parse(processedDae, '');
        const scene = collada.scene;

        const exporter = new GLTFExporter();
        exporter.parse(
          scene,
          (gltf) => {
            resolve(gltf as ArrayBuffer);
          },
          (err) => reject(err),
          { binary: true }
        );
      } catch (err) {
        reject(err);
      }
    });
  }

  private async renderModelToCesium(gltfBuffer: ArrayBuffer, coords: any) {
    const position = Cesium.Cartesian3.fromDegrees(coords.longitude, coords.latitude, coords.altitude);
    const heading = Cesium.Math.toRadians(coords.heading);
    const hpr = new Cesium.HeadingPitchRoll(heading, 0, 0);
    const orientation = Cesium.Transforms.headingPitchRollQuaternion(position, hpr);

    const modelMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(position, hpr);

    const model = await Cesium.Model.fromGltfAsync({
      gltf: new Uint8Array(gltfBuffer),
      modelMatrix: modelMatrix,
      scale: 1.0,
    });

    this.mapManager.viewer.scene.primitives.add(model);
    
    // 飛至模型位置
    this.mapManager.viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(coords.longitude, coords.latitude, coords.altitude + 200),
      orientation: {
        heading: 0,
        pitch: Cesium.Math.toRadians(-45),
        roll: 0
      }
    });
  }
}
