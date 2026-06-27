import JSZip from 'jszip';
import * as THREE from 'three';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import * as Cesium from 'cesium';
import { MapManager } from '../map/MapManager';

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
    
    // 優先尋找 Model 節點內的定位，避免抓到 LookAt 或 Camera 的視角座標
    const modelNodes = xmlDoc.getElementsByTagName('Model');
    let locationNode = null;
    let orientationNode = null;
    let scaleNode = null;
    let altitudeModeNode = null;

    if (modelNodes.length > 0) {
      locationNode = modelNodes[0].getElementsByTagName('Location')[0];
      orientationNode = modelNodes[0].getElementsByTagName('Orientation')[0];
      scaleNode = modelNodes[0].getElementsByTagName('Scale')[0];
      altitudeModeNode = modelNodes[0].getElementsByTagName('altitudeMode')[0];
    }

    // Fallback 如果沒有找到 Model，往上層或全域尋找 Location
    if (!locationNode) locationNode = xmlDoc.getElementsByTagName('Location')[0];

    let lon = 121.5, lat = 25.0, alt = 0;
    let heading = 0, tilt = 0, roll = 0;
    let scaleX = 1, scaleY = 1, scaleZ = 1;
    let altitudeMode = 'clampToGround';

    if (altitudeModeNode) {
      altitudeMode = altitudeModeNode.textContent || 'clampToGround';
    }

    if (locationNode) {
      const lonNode = locationNode.getElementsByTagName('longitude')[0];
      const latNode = locationNode.getElementsByTagName('latitude')[0];
      const altNode = locationNode.getElementsByTagName('altitude')[0];
      if (lonNode) lon = parseFloat(lonNode.textContent || '0');
      if (latNode) lat = parseFloat(latNode.textContent || '0');
      if (altNode) alt = parseFloat(altNode.textContent || '0');
    } else {
      // 再 fallback 尋找任何經緯度
      const lonNode = xmlDoc.getElementsByTagName('longitude')[0];
      const latNode = xmlDoc.getElementsByTagName('latitude')[0];
      if (lonNode) lon = parseFloat(lonNode.textContent || '0');
      if (latNode) lat = parseFloat(latNode.textContent || '0');
    }

    if (orientationNode) {
      const hNode = orientationNode.getElementsByTagName('heading')[0];
      const tNode = orientationNode.getElementsByTagName('tilt')[0];
      const rNode = orientationNode.getElementsByTagName('roll')[0];
      if (hNode) heading = parseFloat(hNode.textContent || '0');
      if (tNode) tilt = parseFloat(tNode.textContent || '0');
      if (rNode) roll = parseFloat(rNode.textContent || '0');
    } else {
      const hNode = xmlDoc.getElementsByTagName('heading')[0];
      if (hNode) heading = parseFloat(hNode.textContent || '0');
    }

    if (scaleNode) {
      const xNode = scaleNode.getElementsByTagName('x')[0];
      const yNode = scaleNode.getElementsByTagName('y')[0];
      const zNode = scaleNode.getElementsByTagName('z')[0];
      if (xNode) scaleX = parseFloat(xNode.textContent || '1');
      if (yNode) scaleY = parseFloat(yNode.textContent || '1');
      if (zNode) scaleZ = parseFloat(zNode.textContent || '1');
    }

    return {
      longitude: lon,
      latitude: lat,
      altitude: alt,
      heading, tilt, roll,
      scaleX, scaleY, scaleZ,
      altitudeMode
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
      let isTextureLoading = false;

      loadingManager.onStart = () => {
        isTextureLoading = true;
      };

      const loader = new ColladaLoader(loadingManager);
      
      try {
        const collada = loader.parse(processedDae, '');
        const scene = collada.scene;

        // KML 通常預設 up-axis 為 Z，Three.js ColladaLoader 會根據 dae 檔內的定義轉換
        // 我們在此確保旋轉為正常的坐標系

        const doExport = () => {
          const exporter = new GLTFExporter();
          exporter.parse(
            scene,
            (gltf) => resolve(gltf as ArrayBuffer),
            (err) => reject(err),
            { binary: true }
          );
        };

        if (isTextureLoading) {
          loadingManager.onLoad = () => doExport();
          loadingManager.onError = (url) => {
            console.warn(`貼圖載入失敗: ${url}`);
            // 即使部分貼圖失敗，仍嘗試匯出
            doExport();
          };
        } else {
          // 沒有貼圖需要載入，直接匯出
          doExport();
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  private async renderModelToCesium(gltfBuffer: ArrayBuffer, coords: any) {
    let finalAltitude = coords.altitude;

    // 若不是絕對高程，且具有地形資料，需進行貼地計算 (可選)
    if (coords.altitudeMode !== 'absolute') {
      try {
        const positions = [Cesium.Cartographic.fromDegrees(coords.longitude, coords.latitude)];
        await Cesium.sampleTerrainMostDetailed(this.mapManager.viewer.terrainProvider, positions);
        if (positions[0].height !== undefined) {
          finalAltitude += positions[0].height;
        }
      } catch (e) {
        console.warn('地形高程取樣失敗，使用預設高程', e);
      }
    }

    const position = Cesium.Cartesian3.fromDegrees(coords.longitude, coords.latitude, finalAltitude);
    
    // 轉換 KML Heading, Tilt, Roll (度轉弧度)
    // 【校正】許多從 SketchUp 或 Google Earth 匯出的 KML 模型，其預設坐標系的 +X/+Y 與 Cesium 的預設方向相差 90 度
    // 若發現南北向與東西向顛倒，通常是需要加上或減去 90 度 (Math.PI / 2)
    const headingCorrection = Math.PI / 2; 
    const heading = Cesium.Math.toRadians(coords.heading) + headingCorrection;
    const pitch = Cesium.Math.toRadians(coords.tilt);
    const roll = Cesium.Math.toRadians(coords.roll);
    
    const hpr = new Cesium.HeadingPitchRoll(heading, pitch, roll);
    const modelMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(position, hpr);

    // 處理 Scale
    if (coords.scaleX !== 1 || coords.scaleY !== 1 || coords.scaleZ !== 1) {
      const scaleMatrix = Cesium.Matrix4.fromScale(new Cesium.Cartesian3(coords.scaleX, coords.scaleY, coords.scaleZ));
      Cesium.Matrix4.multiply(modelMatrix, scaleMatrix, modelMatrix);
    }

    const gltfBlob = new Blob([gltfBuffer], { type: 'model/gltf-binary' });
    const gltfUrl = URL.createObjectURL(gltfBlob);

    const model = await Cesium.Model.fromGltfAsync({
      url: gltfUrl,
      modelMatrix: modelMatrix
    });

    this.mapManager.viewer.scene.primitives.add(model);
    
    // 飛至模型位置
    this.mapManager.viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(coords.longitude, coords.latitude, finalAltitude + 150),
      orientation: {
        heading: Cesium.Math.toRadians(0),
        pitch: Cesium.Math.toRadians(-30),
        roll: 0
      }
    });
  }
}
