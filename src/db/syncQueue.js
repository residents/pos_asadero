// syncQueue.js - Cola de sincronización entre IndexedDB local y Supabase remoto
import { supabase } from '../services/supabaseClient';
import {
  enqueueSync, markSynced, markFailed,
  put, clear, getPendingSync, getFailedSync, STORES,
} from './localStore';

const SYNC_INTERVAL_MS = 30000; // 30 segundos
let syncInterval = null;
let isSyncing = false;

export const SYNC_STATUS = {
  IDLE: 'idle',
  SYNCING: 'syncing',
  ONLINE: 'online',
  OFFLINE: 'offline',
  ERROR: 'error',
};

let statusListeners = new Set();
let currentStatus = SYNC_STATUS.IDLE;

// Inicializar estado según conectividad del navegador al cargar
if (typeof navigator !== 'undefined') {
  currentStatus = navigator.onLine ? SYNC_STATUS.IDLE : SYNC_STATUS.OFFLINE;
}

function notifyStatus(status) {
  currentStatus = status;
  statusListeners.forEach(cb => cb(status));
}

export function onSyncStatusChange(callback) {
  statusListeners.add(callback);
  return () => statusListeners.delete(callback);
}

export function getSyncStatus() {
  return currentStatus;
}

// Verificar conectividad con Supabase
async function isOnline() {
  // Primero check rápido del navegador
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  try {
    // Probar con un recurso estático que no requiere auth
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/print-proxy-config`, {
      method: 'OPTIONS',
      signal: controller.signal,
    });
    clearTimeout(timeout);
    // Cualquier respuesta (incluso 401/403) significa que el servidor es alcanzable
    return res.status !== 0;
  } catch {
    return false;
  }
}

// Sincronizar una operación pendiente
async function syncOperation(op) {
  const { table, operation, data } = op;

  try {
    switch (table) {
      case 'orders': {
        if (operation === 'cancel') {
          // Cancelación server-side con PIN validado por la Edge Function
          const { error } = await supabase.functions.invoke('cancel-order', { body: data });
          if (error) throw error;
          if (data?.error) throw new Error(data.error);
          break;
        }
        if (operation === 'insert' || operation === 'update') {
          const { error } = await supabase
            .schema('asadero')
            .from('orders')
            .upsert(data, { onConflict: 'order_number' });
          if (error) throw error;
        } else if (operation === 'delete') {
          const { error } = await supabase
            .schema('asadero')
            .from('orders')
            .delete()
            .eq('id', data.id);
          if (error) throw error;
        }
        break;
      }
      case 'orders_detail': {
        if (operation === 'insert' || operation === 'update') {
          const { error } = await supabase
            .schema('asadero')
            .from('orders_detail')
            .upsert(data);
          if (error) throw error;
        } else if (operation === 'delete') {
          const { error } = await supabase
            .schema('asadero')
            .from('orders_detail')
            .delete()
            .eq('id', data.id);
          if (error) throw error;
        }
        break;
      }
      case 'clients': {
        if (operation === 'insert' || operation === 'update') {
          const { error } = await supabase
            .schema('asadero')
            .from('clients')
            .upsert(data);
          if (error) throw error;
        } else if (operation === 'delete') {
          const { error } = await supabase
            .schema('asadero')
            .from('clients')
            .delete()
            .eq('id', data.id);
          if (error) throw error;
        }
        break;
      }
      case 'productos':
      case 'products': {
        if (operation === 'insert' || operation === 'update') {
          const { error } = await supabase
            .schema('asadero')
            .from('products')
            .upsert(data);
          if (error) throw error;
        } else if (operation === 'delete') {
          const { error } = await supabase
            .schema('asadero')
            .from('products')
            .delete()
            .eq('id', data.id);
          if (error) throw error;
        }
        break;
      }
      case 'categories': {
        if (operation === 'insert' || operation === 'update') {
          const { error } = await supabase
            .schema('asadero')
            .from('categories')
            .upsert(data);
          if (error) throw error;
        } else if (operation === 'delete') {
          const { error } = await supabase
            .schema('asadero')
            .from('categories')
            .delete()
            .eq('id', data.id);
          if (error) throw error;
        }
        break;
      }
      default:
        throw new Error(`Tabla no soportada para sincronización: ${table}`);
    }

    await markSynced(op.id);
    return true;
  } catch (err) {
    console.error(`[SyncQueue] Error sincronizando ${table}/${operation}:`, err.message);
    await markFailed(op.id);
    return false;
  }
}

// Ejecutar sincronización completa
export async function syncNow() {
  if (isSyncing) return;
  if (!(await isOnline())) {
    notifyStatus(SYNC_STATUS.OFFLINE);
    return { synced: 0, failed: 0, offline: true };
  }

  isSyncing = true;
  notifyStatus(SYNC_STATUS.SYNCING);

  let synced = 0;
  let failed = 0;

  try {
    // 1. Sincronizar operaciones pendientes locales -> remoto
    const pending = await getPendingSync();
    for (const op of pending) {
      const ok = await syncOperation(op);
      if (ok) synced++; else failed++;
    }

    // 2. Reintentar fallidos (máximo 3 reintentos ya manejado en markFailed)
    const failedOps = await getFailedSync();
    for (const op of failedOps) {
      const ok = await syncOperation(op);
      if (ok) synced++; else failed++;
    }

    // 3. Traer cambios remotos -> local (órdenes recientes, productos, categorías)
    // Traer órdenes recientes del servidor
    const { data: remoteOrders } = await supabase
      .schema('asadero')
      .from('orders')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(100);

    if (remoteOrders) {
      await clear(STORES.ORDERS);
      for (const o of remoteOrders) {
        await put(STORES.ORDERS, o);
      }
    }

    // Traer productos activos
    const { data: remoteProducts } = await supabase
      .schema('asadero')
      .from('products')
      .select('*')
      .eq('is_active', true);

    if (remoteProducts) {
      await clear(STORES.PRODUCTS);
      for (const p of remoteProducts) {
        await put(STORES.PRODUCTS, p);
      }
    }

    // Traer categorías activas
    const { data: remoteCategories } = await supabase
      .schema('asadero')
      .from('categories')
      .select('*')
      .eq('is_active', true);

    if (remoteCategories) {
      await clear(STORES.CATEGORIES);
      for (const c of remoteCategories) {
        await put(STORES.CATEGORIES, c);
      }
    }

    notifyStatus(SYNC_STATUS.ONLINE);
    return { synced, failed, offline: false };
  } catch (err) {
    console.error('[SyncQueue] Error en sincronización:', err.message);
    notifyStatus(SYNC_STATUS.ERROR);
    return { synced, failed, offline: false, error: err.message };
  } finally {
    isSyncing = false;
  }
}

// Iniciar sincronización periódica
export function startSync(intervalMs = SYNC_INTERVAL_MS) {
  if (syncInterval) clearInterval(syncInterval);
  syncInterval = setInterval(async () => {
    await syncNow();
  }, intervalMs);
  console.log(`[SyncQueue] Sincronización automática iniciada cada ${intervalMs}ms`);
}

// Detener sincronización periódica
export function stopSync() {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
  }
}

// Detectar cambios en conectividad del navegador
export function initOnlineListener() {
  if (typeof window === 'undefined') return;

  window.addEventListener('online', async () => {
    notifyStatus(SYNC_STATUS.IDLE);
    console.log('[SyncQueue] Navegador en línea, sincronizando...');
    await syncNow();
  });

  window.addEventListener('offline', () => {
    notifyStatus(SYNC_STATUS.OFFLINE);
    console.log('[SyncQueue] Navegador sin conexión');
  });
}

// Operaciones de conveniencia para encolar cambios

export async function queueOrder(order) {
  return enqueueSync('orders', 'upsert', order, order.id);
}

export async function queueOrderItem(detail) {
  return enqueueSync('orders_detail', 'upsert', detail, detail.id);
}

export async function queueClient(client) {
  return enqueueSync('clients', 'upsert', client, client.id);
}

export async function queueProduct(product) {
  return enqueueSync('products', 'upsert', product, product.id);
}

export async function queueCategory(category) {
  return enqueueSync('categories', 'upsert', category, category.id);
}

export async function queueDelete(table, id) {
  return enqueueSync(table, 'delete', { id }, id);
}

export default {
  syncNow,
  startSync,
  stopSync,
  onSyncStatusChange,
  getSyncStatus,
  initOnlineListener,
  queueOrder,
  queueOrderItem,
  queueClient,
  queueProduct,
  queueCategory,
  queueDelete,
};
