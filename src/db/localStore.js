// localStore.js - Almacenamiento local IndexedDB para modo offline
// Replica las tablas clave del esquema asadero para operación sin conexión

const DB_NAME = 'restaurante_pos_db';
const DB_VERSION = 1;

const STORES = {
  CATEGORIES: 'categories',
  PRODUCTS: 'products',
  TABLES: 'tables',
  CLIENTS: 'clients',
  ORDERS: 'orders',
  ORDERS_DETAIL: 'orders_detail',
  STAFF: 'staff',
  SYNC_QUEUE: 'sync_queue',
  PRINT_PROXY_CONFIG: 'print_proxy_config',
  DEVICE_ASSIGNMENT: 'device_assignment',
};

let dbInstance = null;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;

      // Categorías
      if (!db.objectStoreNames.contains(STORES.CATEGORIES)) {
        const store = db.createObjectStore(STORES.CATEGORIES, { keyPath: 'id' });
        store.createIndex('is_active', 'is_active', { unique: false });
        store.createIndex('display_order', 'display_order', { unique: false });
      }

      // Productos
      if (!db.objectStoreNames.contains(STORES.PRODUCTS)) {
        const store = db.createObjectStore(STORES.PRODUCTS, { keyPath: 'id' });
        store.createIndex('category_id', 'category_id', { unique: false });
        store.createIndex('is_active', 'is_active', { unique: false });
        store.createIndex('display_order', 'display_order', { unique: false });
        store.createIndex('type', 'type', { unique: false });
      }

      // Mesas
      if (!db.objectStoreNames.contains(STORES.TABLES)) {
        const store = db.createObjectStore(STORES.TABLES, { keyPath: 'id' });
        store.createIndex('is_active', 'is_active', { unique: false });
        store.createIndex('name', 'name', { unique: true });
      }

      // Clientes
      if (!db.objectStoreNames.contains(STORES.CLIENTS)) {
        const store = db.createObjectStore(STORES.CLIENTS, { keyPath: 'id' });
        store.createIndex('phone', 'phone', { unique: false });
      }

      // Staff / Usuarios
      if (!db.objectStoreNames.contains(STORES.STAFF)) {
        const store = db.createObjectStore(STORES.STAFF, { keyPath: 'id' });
        store.createIndex('role', 'role', { unique: false });
        store.createIndex('active', 'active', { unique: false });
      }

      // Órdenes
      if (!db.objectStoreNames.contains(STORES.ORDERS)) {
        const store = db.createObjectStore(STORES.ORDERS, { keyPath: 'id' });
        store.createIndex('order_number', 'order_number', { unique: true });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('table_id', 'table_id', { unique: false });
        store.createIndex('created_at', 'created_at', { unique: false });
      }

      // Detalle de órdenes
      if (!db.objectStoreNames.contains(STORES.ORDERS_DETAIL)) {
        const store = db.createObjectStore(STORES.ORDERS_DETAIL, { keyPath: 'id' });
        store.createIndex('order_id', 'order_id', { unique: false });
        store.createIndex('product_id', 'product_id', { unique: false });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('destination', 'destination', { unique: false });
      }

      // Cola de sincronización
      if (!db.objectStoreNames.contains(STORES.SYNC_QUEUE)) {
        const store = db.createObjectStore(STORES.SYNC_QUEUE, { keyPath: 'id', autoIncrement: true });
        store.createIndex('table', 'table', { unique: false });
        store.createIndex('operation', 'operation', { unique: false });
        store.createIndex('created_at', 'created_at', { unique: false });
      }

      // Configuración de print proxy
      if (!db.objectStoreNames.contains(STORES.PRINT_PROXY_CONFIG)) {
        db.createObjectStore(STORES.PRINT_PROXY_CONFIG, { keyPath: 'id' });
      }

      // Asignación de dispositivo
      if (!db.objectStoreNames.contains(STORES.DEVICE_ASSIGNMENT)) {
        db.createObjectStore(STORES.DEVICE_ASSIGNMENT, { keyPath: 'id' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getDB() {
  if (!dbInstance) dbInstance = await openDB();
  return dbInstance;
}

// Generic CRUD helpers

export async function put(storeName, item) {
  const db = await getDB();
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  store.put(item);
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  return item;
}

export async function get(storeName, key) {
  const db = await getDB();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  const req = store.get(key);
  await new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return req.result;
}

export async function getAll(storeName) {
  const db = await getDB();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  const req = store.getAll();
  await new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return req.result;
}

export async function deleteItem(storeName, key) {
  const db = await getDB();
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  store.delete(key);
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

export async function clear(storeName) {
  const db = await getDB();
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  store.clear();
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

// Sync queue operations

export async function enqueueSync(table, operation, data, localId = null) {
  const item = {
    table,
    operation, // 'insert', 'update', 'delete'
    data,
    local_id: localId,
    created_at: new Date().toISOString(),
    retry_count: 0,
    status: 'pending', // pending, synced, failed
  };
  return put(STORES.SYNC_QUEUE, item);
}

export async function getPendingSync() {
  return getAll(STORES.SYNC_QUEUE).then(items => items.filter(i => i.status === 'pending'));
}

export async function markSynced(id) {
  const item = await get(STORES.SYNC_QUEUE, id);
  if (item) {
    item.status = 'synced';
    item.synced_at = new Date().toISOString();
    return put(STORES.SYNC_QUEUE, item);
  }
}

export async function markFailed(id) {
  const item = await get(STORES.SYNC_QUEUE, id);
  if (item) {
    item.retry_count = (item.retry_count || 0) + 1;
    item.status = item.retry_count >= 3 ? 'failed' : 'pending';
    item.last_error_at = new Date().toISOString();
    return put(STORES.SYNC_QUEUE, item);
  }
}

export async function getFailedSync() {
  return getAll(STORES.SYNC_QUEUE).then(items => items.filter(i => i.status === 'failed'));
}

// Print proxy config storage

export async function savePrintProxyConfig(config) {
  return put(STORES.PRINT_PROXY_CONFIG, { id: 'current', ...config, updated_at: new Date().toISOString() });
}

export async function getPrintProxyConfig() {
  return get(STORES.PRINT_PROXY_CONFIG, 'current');
}

// Device assignment storage

export async function saveDeviceAssignment(assignment) {
  return put(STORES.DEVICE_ASSIGNMENT, { id: 'current', ...assignment, updated_at: new Date().toISOString() });
}

export async function getDeviceAssignment() {
  return get(STORES.DEVICE_ASSIGNMENT, 'current');
}

// Cache helpers para entidades maestras

export async function cacheEntities(storeName, entities) {
  await clear(storeName);
  for (const e of entities) {
    await put(storeName, e);
  }
}

export { STORES };
