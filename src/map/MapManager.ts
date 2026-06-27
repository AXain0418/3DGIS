import * as Cesium from 'cesium';

export class MapManager {
  public viewer: Cesium.Viewer;
  private eMapProvider!: Cesium.WebMapTileServiceImageryProvider;
  private orthoProvider!: Cesium.WebMapTileServiceImageryProvider;

  constructor(containerId: string) {
    this.viewer = new Cesium.Viewer(containerId, {
      animation: false,
      baseLayerPicker: false,
      fullscreenButton: false,
      geocoder: false,
      homeButton: false,
      infoBox: false,
      sceneModePicker: false,
      selectionIndicator: false,
      timeline: false,
      navigationHelpButton: false,
      navigationInstructionsInitiallyVisible: false,
      scene3DOnly: true,
      shadows: true
      // terrain: Cesium.Terrain.fromWorldTerrain() // 移除預設地形以避免無 Token 時報錯 (401)
    });

    // 隱藏版權資訊
    (this.viewer.cesiumWidget.creditContainer as HTMLElement).style.display = 'none';
  }

  public async initialize() {
    // 初始化內政部通用電子地圖 WMTS
    this.eMapProvider = new Cesium.WebMapTileServiceImageryProvider({
      url: 'https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/{TileMatrix}/{TileRow}/{TileCol}',
      layer: 'EMAP',
      style: 'default',
      format: 'image/jpeg',
      tileMatrixSetID: 'GoogleMapsCompatible',
      maximumLevel: 19
    });

    // 初始化正射影像圖 WMTS
    this.orthoProvider = new Cesium.WebMapTileServiceImageryProvider({
      url: 'https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/GoogleMapsCompatible/{TileMatrix}/{TileRow}/{TileCol}',
      layer: 'PHOTO2',
      style: 'default',
      format: 'image/jpeg',
      tileMatrixSetID: 'GoogleMapsCompatible',
      maximumLevel: 19
    });

    // 預設加入通用電子地圖
    this.viewer.imageryLayers.removeAll();
    this.viewer.imageryLayers.addImageryProvider(this.eMapProvider);
    
    // 將視角飛至台灣
    this.viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(120.97, 23.97, 800000)
    });
  }

  public setBaseMap(type: 'e-Map' | 'ortho') {
    this.viewer.imageryLayers.removeAll();
    if (type === 'e-Map') {
      this.viewer.imageryLayers.addImageryProvider(this.eMapProvider);
    } else {
      this.viewer.imageryLayers.addImageryProvider(this.orthoProvider);
    }
  }

  public toggleShadows(enabled: boolean) {
    this.viewer.shadows = enabled;
    this.viewer.scene.globe.enableLighting = enabled;
  }

  public setTime(hour: number) {
    const date = new Date();
    date.setHours(Math.floor(hour), (hour % 1) * 60, 0, 0);
    this.viewer.clock.currentTime = Cesium.JulianDate.fromDate(date);
  }

  public flyToBookmark(cameraState: { position: Cesium.Cartesian3; heading: number; pitch: number; roll: number }) {
    this.viewer.camera.flyTo({
      destination: cameraState.position,
      orientation: {
        heading: cameraState.heading,
        pitch: cameraState.pitch,
        roll: cameraState.roll
      }
    });
  }

  public getCameraState() {
    return {
      position: this.viewer.camera.position.clone(),
      heading: this.viewer.camera.heading,
      pitch: this.viewer.camera.pitch,
      roll: this.viewer.camera.roll
    };
  }

  public clearModels() {
    this.viewer.entities.removeAll();
    this.viewer.scene.primitives.removeAll();
  }
}
