import { MapManager } from '../map/MapManager';
import { KmzProcessor } from '../kmz/KmzProcessor';

export class UIManager {
  private bookmarks: any[] = [];

  constructor(private mapManager: MapManager, private kmzProcessor: KmzProcessor) {}

  public initialize() {
    this.bindBaseMapEvents();
    this.bindFileEvents();
    this.bindTimeEvents();
    this.bindBookmarkEvents();
    this.bindResetEvent();
  }

  private bindBaseMapEvents() {
    const radios = document.querySelectorAll<HTMLInputElement>('input[name="baseMap"]');
    radios.forEach(radio => {
      radio.addEventListener('change', (e) => {
        const target = e.target as HTMLInputElement;
        this.mapManager.setBaseMap(target.value as 'e-Map' | 'ortho');
      });
    });
  }

  private bindFileEvents() {
    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput') as HTMLInputElement;

    dropZone?.addEventListener('click', () => fileInput.click());
    
    dropZone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });

    dropZone?.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));

    dropZone?.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        this.handleFile(files[0]);
      }
    });

    fileInput?.addEventListener('change', (e) => {
      const files = (e.target as HTMLInputElement).files;
      if (files && files.length > 0) {
        this.handleFile(files[0]);
      }
    });
  }

  private async handleFile(file: File) {
    if (!file.name.toLowerCase().endsWith('.kmz')) {
      alert('請上傳 .kmz 格式之檔案！');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      alert('檔案過大，建議限制在 50MB 以內！');
      // 這裡僅作提示，依舊嘗試解析
    }

    this.showLoading('檔案準備中...');
    try {
      await this.kmzProcessor.processFile(file, (msg) => this.updateLoadingText(msg));
    } catch (err: any) {
      alert(err.message);
    } finally {
      this.hideLoading();
    }
  }

  private bindTimeEvents() {
    const shadowToggle = document.getElementById('shadowToggle') as HTMLInputElement;
    const timeSlider = document.getElementById('timeSlider') as HTMLInputElement;
    const timeDisplay = document.getElementById('timeDisplay');

    shadowToggle?.addEventListener('change', (e) => {
      this.mapManager.toggleShadows((e.target as HTMLInputElement).checked);
    });

    timeSlider?.addEventListener('input', (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      const hours = Math.floor(val);
      const mins = val % 1 === 0 ? '00' : '30';
      if (timeDisplay) timeDisplay.textContent = `${hours.toString().padStart(2, '0')}:${mins}`;
      this.mapManager.setTime(val);
    });
  }

  private bindBookmarkEvents() {
    const addBookmarkBtn = document.getElementById('addBookmarkBtn');
    const bookmarkList = document.getElementById('bookmarkList');

    addBookmarkBtn?.addEventListener('click', () => {
      const state = this.mapManager.getCameraState();
      const name = `視角 ${this.bookmarks.length + 1}`;
      this.bookmarks.push({ name, state });
      
      if (bookmarkList) {
        const li = document.createElement('li');
        li.className = 'bookmark-item';
        li.innerHTML = `<span>${name}</span> <span style="font-size: 12px">👁</span>`;
        li.addEventListener('click', () => this.mapManager.flyToBookmark(state));
        bookmarkList.appendChild(li);
      }
    });
  }

  private bindResetEvent() {
    const resetBtn = document.getElementById('resetBtn');
    resetBtn?.addEventListener('click', () => {
      if(confirm('確定要清除所有匯入的模型嗎？')) {
        this.mapManager.clearModels();
        this.bookmarks = [];
        const bookmarkList = document.getElementById('bookmarkList');
        if (bookmarkList) bookmarkList.innerHTML = '';
      }
    });
  }

  private showLoading(msg: string) {
    const mask = document.getElementById('loadingMask');
    const text = document.getElementById('loadingText');
    if (mask) mask.classList.remove('hidden');
    if (text) text.textContent = msg;
  }

  private updateLoadingText(msg: string) {
    const text = document.getElementById('loadingText');
    if (text) text.textContent = msg;
  }

  private hideLoading() {
    const mask = document.getElementById('loadingMask');
    if (mask) mask.classList.add('hidden');
  }
}
