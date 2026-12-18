// offlineService.js - Wrapper offline-first para operaciones clave de Supabase
// Cuando no hay conexión, lee/escribe desde IndexedDB y encola para sincronizar
import {
  put, getAll, cacheEntities, STORES,
  enqueueSync,
} from '../db/localStore';
import { syncNow } from '../db/syncQueue';
import { supabase } from './supabaseClient';

const OFFLINE_STORE_MAP = {
  categories: STORES.CATEGORIES,
  products: STORES.PRODUCTS,
  tables: STORES.TABLES,
  clients: STORES.CLIENTS,
  orders: STORES.ORDERS,
  orders_detail: STORES.ORDERS_DETAIL,
};

let isOnlineCache = null;
let onlineCheckTime = 0;
const ONLINE_CACHE_TTL = 10000; // 10 segundos

export async function checkOnline() {
  const now = Date.now();
  if (isOnlineCache !== null && now - onlineCheckTime < ONLINE_CACHE_TTL) {
    return isOnlineCache;
  }
  // Si el navegador reporta offline, no hacemos peticiones de red
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    isOnlineCache = false;
    onlineCheckTime = now;
    return false;
  }
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    // Usar OPTIONS al Edge Function que no requiere auth para GET
    await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/print-proxy-config`, {
      method: 'OPTIONS',
      signal: controller.signal,
    });
    clearTimeout(timeout);
    isOnlineCache = true;
  } catch {
    isOnlineCache = false;
  }
  onlineCheckTime = now;
  return isOnlineCache;
}

// ==========================================
// CATEGORÍAS
// ==========================================
export async function getCategoriesOffline() {
  const online = await checkOnline();
  if (online) {
    try {
      const { data, error } = await supabase
        .schema('asadero')
        .from('categories')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true });
      if (!error && data) {
        const normalized = data.map(c => ({ ...c, image: c.image_url }));
        await cacheEntities(STORES.CATEGORIES, normalized);
        return normalized;
      }
    } catch { /* fall through to local */ }
  }
  const local = await getAll(STORES.CATEGORIES);
  return local.filter(c => c.is_active).sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
}

export async function saveCategoryOffline(category) {
  const online = await checkOnline();
  if (online) {
    try {
      const { data, error } = await supabase
        .schema('asadero')
        .from('categories')
        .upsert(category, { onConflict: 'id' })
        .select();
      if (!error) {
        await put(STORES.CATEGORIES, data[0]);
        return data[0];
      }
    } catch { /* fall through to local */ }
  }
  await put(STORES.CATEGORIES, category);
  await enqueueSync('categories', 'upsert', category, category.id);
  return category;
}

// ==========================================
// PRODUCTOS
// ==========================================
export async function getProductsOffline() {
  const { normalizeProduct } = await import('./restaurantService');
  const online = await checkOnline();
  if (online) {
    try {
      let { data, error } = await supabase
        .schema('asadero')
        .from('products')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true })
        .order('name', { ascending: true });

      if (error && /display_order/.test(error.message || '')) {
        ({ data, error } = await supabase
          .schema('asadero')
          .from('products')
          .select('*')
          .eq('is_active', true)
          .order('name', { ascending: true }));
      }

      if (!error && data) {
        const normalized = data.map(p => normalizeProduct(p));
        await cacheEntities(STORES.PRODUCTS, normalized);
        return normalized;
      }
    } catch { /* fall through to local */ }
  }
  const local = await getAll(STORES.PRODUCTS);
  return local
    .filter(p => p.is_active)
    .map(p => normalizeProduct(p))
    .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
}

export async function saveProductOffline(product) {
  const online = await checkOnline();
  if (online) {
    try {
      const { data, error } = await supabase
        .schema('asadero')
        .from('products')
        .upsert(product)
        .select();
      if (!error) {
        await put(STORES.PRODUCTS, data[0]);
        return data[0];
      }
    } catch { /* fall through to local */ }
  }
  await put(STORES.PRODUCTS, product);
  await enqueueSync('products', 'upsert', product, product.id);
  return product;
}

// ==========================================
// MESAS
// ==========================================
export async function getTablesOffline() {
  const online = await checkOnline();
  if (online) {
    try {
      const { data, error } = await supabase
        .schema('asadero')
        .from('tables')
        .select('*')
        .eq('is_active', true)
        .order('name', { ascending: true });
      if (!error && data) {
        await cacheEntities(STORES.TABLES, data);
        return data;
      }
    } catch { /* fall through to local */ }
  }
  return getAll(STORES.TABLES).then(tables => tables.filter(t => t.is_active));
}

export async function setTableStatusOffline(tableName, status) {
  const online = await checkOnline();
  if (online) {
    try {
      const { error } = await supabase
        .schema('asadero')
        .from('tables')
        .update({ status })
        .eq('name', tableName);
      if (!error) return;
    } catch { /* fall through to local */ }
  }
  // Actualizar localmente
  const tables = await getAll(STORES.TABLES);
  for (const t of tables) {
    if (t.name === tableName) {
      t.status = status;
      await put(STORES.TABLES, t);
    }
  }
}

// ==========================================
// PERSONAL / STAFF (OFFLINE)
// ==========================================
export async function getStaffOffline() {
  const online = await checkOnline();
  if (online) {
    try {
      const { getStaff } = await import('./restaurantService');
      const staff = await getStaff();
      await cacheEntities(STORES.STAFF, staff);
      return staff;
    } catch { /* fall through to local */ }
  }
  return getAll(STORES.STAFF);
}

// ==========================================
// ÓRDENES
// ==========================================
export async function saveOrderOffline(order) {
  const online = await checkOnline();
  if (online) {
    try {
      // Importar saveOrder del restaurantService para lógica completa
      const { saveOrder } = await import('./restaurantService');
      const saved = await saveOrder(order);
      await put(STORES.ORDERS, saved);
      return saved;
    } catch (err) {
      console.warn('[OfflineService] Supabase falló, guardando local:', err.message);
    }
  }

  // Guardar localmente y encolar para sincronizar
  const localOrder = {
    ...order,
    id: order.id || Date.now(),
    order_number: order.orderNumber || `CMD-${Date.now()}`,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    _local: true,
  };
  await put(STORES.ORDERS, localOrder);
  await enqueueSync('orders', 'upsert', localOrder, localOrder.id);

  // Guardar detalles localmente
  for (const item of order.items || []) {
    const detail = {
      ...item,
      id: item.id || Date.now() + Math.random(),
      order_id: localOrder.id,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      _local: true,
    };
    await put(STORES.ORDERS_DETAIL, detail);
    await enqueueSync('orders_detail', 'upsert', detail, detail.id);
  }

  return localOrder;
}

export async function getOrdersOffline() {
  const online = await checkOnline();
  if (online) {
    try {
      const { getOrders } = await import('./restaurantService');
      const orders = await getOrders();
      for (const o of orders) {
        await put(STORES.ORDERS, o);
      }
      return orders;
    } catch { /* fall through to local */ }
  }
  return getAll(STORES.ORDERS).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
}

export async function cancelOrderOffline(id, { reason, by, tableName = null, pin }) {
  const adminPin = import.meta.env.VITE_ADMIN_PIN || '1234';
  if (String(pin) !== String(adminPin)) {
    throw new Error('PIN de administrador incorrecto.');
  }
  const online = await checkOnline();
  if (online) {
    try {
      const { cancelOrder } = await import('./restaurantService');
      await cancelOrder(id, { reason, by, tableName, pin });
      return;
    } catch { /* fall through to local */ }
  }

  // Marcar como cancelado localmente y encolar la cancelación para sincronizar
  // (la sincronización la ejecuta vía la Edge Function cancel-order con PIN validado en servidor)
  const orders = await getAll(STORES.ORDERS);
  const order = orders.find(o => o.id === id || o.order_number === id);
  if (order) {
    order.status = 'cancelado';
    order.cancel_reason = reason || null;
    order.canceled_by = by || null;
    order.canceled_at = new Date().toISOString();
    await put(STORES.ORDERS, order);
    await enqueueSync('orders', 'cancel', {
      id: order.id,
      reason: reason || null,
      by: by || null,
      tableName: tableName || null,
      pin,
    }, order.id);
  }

  // Liberar mesa localmente
  if (tableName) {
    await setTableStatusOffline(tableName, 'available');
  }
}

export async function updateOrderItemStatusOffline(orderId, itemId, status) {
  const online = await checkOnline();
  if (online) {
    try {
      const { updateOrderItemStatus } = await import('./restaurantService');
      await updateOrderItemStatus(orderId, itemId, status);
      return;
    } catch { /* fall through to local */ }
  }

  // Actualizar localmente en IndexedDB y encolar
  const orderDetails = await getAll(STORES.ORDERS_DETAIL);
  const detail = orderDetails.find(d => d.id === itemId);
  if (detail) {
    detail.status = status === 'pendiente' ? 'pending' : status;
    detail.updated_at = new Date().toISOString();
    await put(STORES.ORDERS_DETAIL, detail);
    await enqueueSync('orders_detail', 'upsert', detail, detail.id);
  }

  // También actualizar en la orden guardada
  const orders = await getAll(STORES.ORDERS);
  for (const o of orders) {
    if (o.id === orderId && o.items) {
      const item = o.items.find(i => i.id === itemId);
      if (item) {
        item.status = status === 'pending' ? 'pendiente' : status;
        item.updated_at = new Date().toISOString();
      }
    }
  }
}

// ==========================================
// CLIENTES
// ==========================================
export async function getClientsOffline() {
  const online = await checkOnline();
  if (online) {
    try {
      const { getClients } = await import('./restaurantService');
      return await getClients();
    } catch { /* fall through to local */ }
  }
  return getAll(STORES.CLIENTS);
}

export async function saveClientOffline(client) {
  const online = await checkOnline();
  if (online) {
    try {
      const { createClient } = await import('./restaurantService');
      const saved = await createClient(client.name, client.phone);
      await put(STORES.CLIENTS, saved);
      return saved;
    } catch { /* fall through to local */ }
  }
  await put(STORES.CLIENTS, client);
  await enqueueSync('clients', 'upsert', client, client.id);
  return client;
}

// ==========================================
// SINCRONIZACIÓN MANUAL
// ==========================================
export async function syncAll() {
  return syncNow();
}
