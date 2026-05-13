const DB_NAME = 'check-in-app';
const DB_VERSION = 2;

class Database {
  constructor() { this.db = null; }

  async init() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => { this.db = request.result; resolve(); };
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('projects')) {
          db.createObjectStore('projects', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('records')) {
          const store = db.createObjectStore('records', { keyPath: 'id' });
          store.createIndex('projectId', 'projectId', { unique: false });
          store.createIndex('date', 'date', { unique: false });
        }
        if (!db.objectStoreNames.contains('categories')) {
          db.createObjectStore('categories', { keyPath: 'id' });
        }
      };
    });
  }

  // 项目
  async getProjects() {
    const projects = await this._getAll('projects');
    return projects.sort((a, b) => a.order - b.order);
  }

  async getProject(id) { return this._get('projects', id); }

  async saveProject(project) {
    if (!project.id) {
      project.id = this._genId();
      project.createdAt = Date.now();
    }
    return this._put('projects', project);
  }

  async deleteProject(id) {
    const records = await this.getRecordsByProject(id);
    for (const r of records) await this._delete('records', r.id);
    return this._delete('projects', id);
  }

  // 打卡记录
  async getRecordsByProject(projectId) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('records', 'readonly');
      const index = tx.objectStore('records').index('projectId');
      const req = index.getAll(projectId);
      req.onsuccess = () => resolve(req.result.sort((a, b) => b.date.localeCompare(a.date)));
      req.onerror = () => reject(req.error);
    });
  }

  async getRecordByDate(projectId, date) {
    const records = await this.getRecordsByProject(projectId);
    return records.find(r => r.date === date) || null;
  }

  async getAllRecords() {
    const records = await this._getAll('records');
    return records.sort((a, b) => b.date.localeCompare(a.date));
  }

  async saveRecord(record) {
    if (!record.id) record.id = this._genId();
    return this._put('records', record);
  }

  async deleteRecord(id) { return this._delete('records', id); }

  async getRecord(id) { return this._get('records', id); }

  // 手动分类
  async getCategories() {
    const cats = await this._getAll('categories');
    return cats.sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  async saveCategory(cat) {
    if (!cat.id) cat.id = this._genId();
    return this._put('categories', cat);
  }

  async deleteCategory(id) { return this._delete('categories', id); }

  // 工具
  _genId() { return Date.now().toString(36) + Math.random().toString(36).substr(2, 9); }

  _getAll(store) {
    return new Promise((resolve, reject) => {
      const req = this.db.transaction(store, 'readonly').objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  _get(store, key) {
    return new Promise((resolve, reject) => {
      const req = this.db.transaction(store, 'readonly').objectStore(store).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  _put(store, value) {
    return new Promise((resolve, reject) => {
      const req = this.db.transaction(store, 'readwrite').objectStore(store).put(value);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  _delete(store, key) {
    return new Promise((resolve, reject) => {
      const req = this.db.transaction(store, 'readwrite').objectStore(store).delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }
}

const db = new Database();
