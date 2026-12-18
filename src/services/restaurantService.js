import { supabase } from './supabaseClient';

// ==========================================
// HELPERS DE OPCIONES / MODIFICADORES
// ==========================================

// Normaliza cualquier formato de options a grupos [{id,name,type,required,choices:[{id,label,default}]}]
export function normalizeOptionGroups(options) {
  if (!Array.isArray(options) || options.length === 0) return [];

  // Formato nuevo: grupos con choices
  if (options.every(o => o && typeof o === 'object' && Array.isArray(o.choices))) {
    return options.map(g => ({
      id: g.id || `grp-${Math.random().toString(36).slice(2, 8)}`,
      name: g.name || 'Opciones',
      type: g.type === 'single' ? 'single' : 'multiple',
      required: !!g.required,
      choices: (g.choices || []).map((c, i) => ({
        id: c.id || `ch-${i}`,
        label: c.label ?? String(c),
        default: !!c.default,
        priceType: c.priceType || 'none',
        priceExtra: Number(c.priceExtra) || 0,
        // NEW: precios por presentación (fallback a priceExtra legacy)
        single_priceExtra: c.single_priceExtra != null ? Number(c.single_priceExtra) : (Number(c.priceExtra) || 0),
        order_priceExtra: c.order_priceExtra != null ? Number(c.order_priceExtra) : (Number(c.priceExtra) || 0)
      }))
    }));
  }

  // Formato plano de modificadores (availableModifiers): agrupar por `group`
  if (options.every(o => o && typeof o === 'object' && o.label && !o.choices)) {
    const byGroup = new Map();
    for (const m of options) {
      if (!byGroup.has(m.group)) {
        byGroup.set(m.group, {
          id: m.group || `grp-${Math.random().toString(36).slice(2, 8)}`,
          name: m.group || 'Opciones',
          type: m.groupType === 'single' ? 'single' : 'multiple',
          required: false,
          choices: [],
        });
      }
      byGroup.get(m.group).choices.push({
        id: m.id,
        label: m.label,
        default: !!m.defaultSelected,
        priceType: m.priceType || 'none',
        priceExtra: Number(m.priceExtra) || 0,
        single_priceExtra: m.single_priceExtra != null ? Number(m.single_priceExtra) : (Number(m.priceExtra) || 0),
        order_priceExtra: m.order_priceExtra != null ? Number(m.order_priceExtra) : (Number(m.priceExtra) || 0)
      });
    }
    return [...byGroup.values()];
  }

  // Formato legado: array plano de strings -> un grupo múltiple
  return [{
    id: 'legacy',
    name: 'Opciones',
    type: 'multiple',
    required: false,
    choices: options.map((label, i) => ({
      id: `legacy-${i}`,
      label: typeof label === 'string' ? label : String(label),
      default: false,
      priceType: 'none',
      priceExtra: 0,
      single_priceExtra: 0,
      order_priceExtra: 0
    }))
  }];
}

// Normaliza un producto crudo (con `options`) al shape usado por la UI:
// optionGroups (grupos con choices) y availableModifiers (choices planos).
export function normalizeProduct(p) {
  if (!p) return p;
  const groups = (Array.isArray(p.optionGroups) && p.optionGroups.length > 0)
    ? p.optionGroups
    : normalizeOptionGroups(p.options);
  return {
    id: p.id,
    name: p.name,
    category: p.category_id,
    price: Number(p.single_price) > 0 ? Number(p.single_price) : Number(p.order_price || 0),
    single_price: Number(p.single_price || 0),
    order_price: Number(p.order_price || 0),
    single_qty: p.single_qty,
    order_qty: p.order_qty,
    unit: p.unit,
    doneness: p.doneness,
    type: p.type === 'drink' ? 'bebida' : 'alimento',
    description: p.description,
    image: p.image_url,
    short_description: p.short_description || null,
    display_order: Number(p.display_order) || 0,
    isPopular: p.is_popular,
    optionGroups: groups,
    availableModifiers: groups.flatMap(g =>
      g.choices.map(c => ({
        id: c.id,
        label: c.label,
        defaultSelected: c.default,
        group: g.id,
        groupType: g.type,
        priceType: c.priceType,
        priceExtra: c.priceExtra,
        single_priceExtra: c.single_priceExtra,
        order_priceExtra: c.order_priceExtra
      }))
    )
  };
}

// Aplana una selección (estructurada o string[]) a string[] de labels
export function flattenSelection(selected) {
  if (!Array.isArray(selected)) return [];
  return selected
    .map(s => (typeof s === 'string' ? s : s?.label))
    .filter(Boolean);
}

// Reconstruye la selección estructurada a partir de labels por grupo
export function buildStructuredSelection(groups, labels) {
  const selected = [];
  (groups || []).forEach(g => {
    (g.choices || []).forEach(c => {
      if (labels.includes(c.label)) {
        selected.push({ group: g.id, choice: c.id, label: c.label });
      }
    });
  });
  return selected;
}

// ==========================================
// 1. CATEGORÍAS & PRODUCTOS REALES (SUPABASE)
// ==========================================

export async function getCategories() {
  const { data, error } = await supabase
    .schema('asadero')
    .from('categories')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true });
  
  if (error) {
    console.error('Error al consultar categorías:', error);
    throw error;
  }
  return (data || []).map(c => ({
    ...c,
    image: c.image_url,
  }));
}

export async function getProducts() {
  const buildQuery = (withOrder) => {
    let query = supabase
      .schema('asadero')
      .from('products')
      .select('*')
      .eq('is_active', true);
    if (withOrder) query = query.order('display_order', { ascending: true });
    return query.order('name', { ascending: true });
  };

  let { data, error } = await buildQuery(true);

  // Respaldo previo a ejecutar add_products_display_order.sql en Supabase:
  // si la columna aún no existe, se conserva el orden alfabético anterior.
  if (error && /display_order/.test(error.message || '')) {
    ({ data, error } = await buildQuery(false));
  }

  if (error) {
    console.error('Error al consultar productos:', error);
    throw error;
  }

  // Normalizar campos para compatibilidad con vistas existentes
  return (data || []).map(p => normalizeProduct(p));
}

export async function createProduct(productData) {
  const payload = { ...productData };
  // Sin orden explícito, el producto nuevo va al final de su categoría.
  if (payload.display_order == null && payload.category_id) {
    const { data: last } = await supabase
      .schema('asadero')
      .from('products')
      .select('display_order')
      .eq('category_id', payload.category_id)
      .order('display_order', { ascending: false })
      .limit(1);
    payload.display_order = ((Number(last?.[0]?.display_order) || 0) + 10);
  }
  const { data, error } = await supabase
    .schema('asadero')
    .from('products')
    .insert([payload])
    .select();
  if (error) throw error;
  return data[0];
}

export async function getCatalogs(type) {
  let query = supabase
    .schema('asadero')
    .from('catalogs')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true })
    .order('name', { ascending: true });
  if (type) query = query.eq('type', type);
  const { data, error } = await query;
  if (error) {
    console.error('Error al consultar catálogos:', error);
    throw error;
  }
  return data || [];
}

export async function createCatalog(type, name) {
  const { data, error } = await supabase
    .schema('asadero')
    .from('catalogs')
    .insert([{ type, name }])
    .select();
  if (error) throw error;
  return data[0];
}

export async function createCategory(name) {
  const base = (name || 'categoria')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'categoria';
  const id = `${base}-${crypto.randomUUID().slice(0, 8)}`;
  const { data, error } = await supabase
    .schema('asadero')
    .from('categories')
    .insert([{ id, name, is_active: true }])
    .select();
  if (error) throw error;
  return data[0];
}

export async function updateProduct(id, updates) {
  const { data, error } = await supabase
    .schema('asadero')
    .from('products')
    .update(updates)
    .eq('id', id)
    .select();
  if (error) throw error;
  return data[0];
}

export async function deleteProduct(id) {
  const { error } = await supabase
    .schema('asadero')
    .from('products')
    .delete()
    .eq('id', id);
  if (error) throw error;
}

// Persiste el orden manual (drag and drop) de una lista de productos.
// orderedIds debe venir en el orden deseado; se asignan 10, 20, 30...
// para dejar huecos ante inserciones futuras sin reescribir todo.
export async function updateProductsOrder(orderedIds) {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) return;
  const results = await Promise.all(
    orderedIds.map((id, i) =>
      supabase
        .schema('asadero')
        .from('products')
        .update({ display_order: (i + 1) * 10 })
        .eq('id', id)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed) throw failed.error;
}

// Persiste el orden manual (drag and drop) de una lista de categorías.
// orderedIds debe venir en el orden deseado; se asignan 10, 20, 30...
// para dejar huecos ante inserciones futuras sin reescribir todo.
export async function updateCategoriesOrder(orderedIds) {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) return;
  const results = await Promise.all(
    orderedIds.map((id, i) =>
      supabase
        .schema('asadero')
        .from('categories')
        .update({ display_order: (i + 1) * 10 })
        .eq('id', id)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed) throw failed.error;
}

// ==========================================
// 2. CLIENTES & FIDELIZACIÓN (SUPABASE)
// ==========================================

export async function getClients(searchTerm = '') {
  let query = supabase
    .schema('asadero')
    .from('clients')
    .select('*')
    .order('created_at', { ascending: false });

  if (searchTerm) {
    query = query.or(`full_name.ilike.%${searchTerm}%,phone.ilike.%${searchTerm}%`);
  }

  const { data, error } = await query;
  if (error) {
    console.error('Error al consultar clientes:', error);
    return [];
  }

  // Última visita = fecha de la orden más reciente del cliente
  const { data: orders } = await supabase
    .schema('asadero')
    .from('orders')
    .select('client_id, created_at')
    .not('client_id', 'is', null)
    .order('created_at', { ascending: false });

  const lastVisitMap = {};
  (orders || []).forEach(o => {
    if (!lastVisitMap[o.client_id]) lastVisitMap[o.client_id] = o.created_at;
  });

  return (data || []).map(c => ({
    id: c.id,
    name: c.full_name,
    phone: c.phone || '',
    points: c.points || 0,
    visits: 1,
    lastVisit: lastVisitMap[c.id] || null,
    metadata: c.metadata || {}
  }));
}

export async function createClient(name, phone = '') {
  const { data, error } = await supabase
    .schema('asadero')
    .from('clients')
    .insert([{
      full_name: name,
      phone: phone || null,
      points: 0,
      is_anonymous: false
    }])
    .select();
  
  if (error) throw error;
  return {
    id: data[0].id,
    name: data[0].full_name,
    phone: data[0].phone,
    points: data[0].points
  };
}

// ==========================================
// 3. PERSONAL / MESEROS (SUPABASE)
// ==========================================

export async function getStaff() {
  const { data, error } = await supabase
    .schema('asadero')
    .from('users')
    .select(`
      id,
      full_name,
      phone,
      employee_code,
      is_active,
      role_id,
      roles:role_id (name)
    `)
    .order('full_name', { ascending: true });

  if (error) {
    console.error('Error al consultar personal:', error);
    return [];
  }

  return (data || []).map(u => ({
    id: u.id,
    name: u.full_name,
    role: u.roles?.name === 'Mesero' ? 'mesero' : 
          u.roles?.name === 'Administrador' ? 'administrativo' :
          u.roles?.name === 'Cocinero' ? 'cocina' : 'barra',
    code: u.employee_code,
    active: u.is_active
  }));
}

// ==========================================
// 4. MESAS (SUPABASE)
// ==========================================

export async function getTables() {
  const { data, error } = await supabase
    .schema('asadero')
    .from('tables')
    .select('*')
    .eq('is_active', true)
    .order('name', { ascending: true });

  if (error) {
    console.error('Error al consultar mesas:', error);
    return [];
  }
  return data || [];
}

// ==========================================
// 5. COMANDAS / ÓRDENES (SUPABASE REAL)
// ==========================================

export async function getOrders() {
  const { data, error } = await supabase
    .schema('asadero')
    .from('orders')
    .select(`
      id,
      order_number,
      table_id,
      status,
      payment_method,
      subtotal,
      total,
      tip,
      notes,
      created_at,
      tables:table_id (name),
      clients:client_id (full_name, phone),
      users:waiter_id (full_name),
      orders_detail (
        id,
        product_id,
        quantity,
        unit_price,
        subtotal,
        selected_doneness,
        selected_options,
        notes,
        status,
        destination,
        products:product_id (name, type, image_url)
      )
    `)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error al consultar órdenes:', error);
    return [];
  }

  return (data || []).map(o => ({
    id: o.id,
    orderNumber: o.order_number,
    table: o.tables?.name || 'Mesa',
    client: o.clients?.full_name || 'Anónimo',
    clientPhone: o.clients?.phone || '',
    waiterName: o.users?.full_name || 'Staff',
    status: o.status,
    paymentMethod: o.payment_method || 'cash',
    total: Number(o.total || 0),
    tip: Number(o.tip || 0),
    createdAt: o.created_at,
    items: (o.orders_detail || []).map(d => ({
      id: d.id,
      product: {
        id: d.product_id,
        name: d.products?.name,
        type: d.products?.type === 'drink' ? 'bebida' : 'alimento',
        price: Number(d.unit_price),
        image: d.products?.image_url
      },
      quantity: d.quantity,
      pricingTier: d.pricing_tier || 'single',
      unitPrice: Number(d.unit_price),
      selectedModifiers: flattenSelection(d.selected_options),
      selectedOptions: d.selected_options || [],
      notes: d.notes,
      destination: d.destination || (d.products?.type === 'drink' ? 'bar' : 'kitchen'),
      itemCreatedAt: d.created_at,
      status: d.status === 'pending' ? 'pendiente' : d.status
    }))
  }));
}

export async function getNextOrderNumber() {
  const { data, error } = await supabase
    .schema('asadero')
    .from('orders')
    .select('order_number')
    .order('id', { ascending: false })
    .limit(1);
  
  console.log('[getNextOrderNumber] data:', data, 'error:', error);
  
  if (error) {
    console.error('Error obteniendo siguiente número de orden:', error);
    return `CMD-${Date.now()}`.slice(-12);
  }
  
  let next = 1;
  if (data && Array.isArray(data) && data.length > 0 && data[0]?.order_number) {
    const m = String(data[0].order_number).match(/(\d+)$/);
    if (m) next = parseInt(m[1], 10) + 1;
  }
  
  const result = `CMD-${String(next).padStart(6, '0')}`;
  console.log('[getNextOrderNumber] generado:', result);
  return result;
}

export async function getOrder(id) {
  const { data, error } = await supabase
    .schema('asadero')
    .from('orders')
    .select(`
      id,
      order_number,
      table_id,
      status,
      subtotal,
      total,
      tip,
      notes,
      created_at,
      tables:table_id (name),
      clients:client_id (full_name, phone),
      users:waiter_id (full_name),
      orders_detail (
        id,
        product_id,
        quantity,
        unit_price,
        subtotal,
        selected_doneness,
        selected_options,
        notes,
        status,
        destination,
        products:product_id (name, type, image_url)
      )
    `)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('Error al consultar orden:', error);
    return null;
  }
  if (!data) return null;

  return {
    id: data.id,
    orderNumber: data.order_number,
    table: data.tables?.name || 'Mesa',
    client: data.clients?.full_name || 'Anónimo',
    clientPhone: data.clients?.phone || '',
    waiterName: data.users?.full_name || 'Staff',
    status: data.status,
    total: Number(data.total || 0),
    tip: Number(data.tip || 0),
    createdAt: data.created_at,
    items: (data.orders_detail || []).map(d => ({
      id: d.id,
      product: {
        id: d.product_id,
        name: d.products?.name,
        type: d.products?.type === 'drink' ? 'bebida' : 'alimento',
        price: Number(d.unit_price),
        image: d.products?.image_url
      },
      quantity: d.quantity,
      pricingTier: d.pricing_tier || 'single',
      unitPrice: Number(d.unit_price),
      selectedModifiers: flattenSelection(d.selected_options),
      selectedOptions: d.selected_options || [],
      notes: d.notes,
      destination: d.destination || (d.products?.type === 'drink' ? 'bar' : 'kitchen'),
      itemCreatedAt: d.created_at,
      status: d.status === 'pending' ? 'pendiente' : d.status
    }))
  };
}

// Suscribe a cambios de una orden (Realtime). Devuelve función de limpieza.
export function subscribeOrder(id, onChange) {
  const channel = supabase
    .channel(`order-status-${id}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'asadero', table: 'orders', filter: `id=eq.${id}` },
      (payload) => onChange(payload.new)
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// Actualiza el estado de un ítem de orden (cocina/barra)
export async function updateOrderItemStatus(orderId, itemId, status) {
  const { error } = await supabase
    .schema('asadero')
    .from('orders_detail')
    .update({ status })
    .eq('id', itemId)
    .eq('order_id', orderId);
  if (error) throw error;
}

// Suscribe a cambios de ítems de orden (Realtime). Devuelve función de limpieza.
export function subscribeOrderDetails(onChange) {
  const channel = supabase
    .channel(`order-details-changes-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'asadero', table: 'orders_detail' },
      (payload) => onChange(payload.new)
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'asadero', table: 'orders_detail' },
      (payload) => onChange(payload.new)
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// Sube una imagen de producto al bucket público y devuelve su URL
export async function uploadProductImage(file) {
  const ext = (file.name?.split('.').pop() || 'jpg').toLowerCase();
  const path = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage
    .from('product-images')
    .upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from('product-images').getPublicUrl(path);
  return data.publicUrl;
}

export async function saveOrder(order) {
  // Resolver table_id por nombre
  let tableId = null;
  if (order.table) {
    const { data: t } = await supabase
      .schema('asadero').from('tables').select('id').eq('name', order.table).maybeSingle();
    tableId = t?.id ?? null;
  }

  // Resolver client_id por id o por nombre
  let clientId = order.clientId || null;
  if (!clientId && order.client && order.client !== 'Anónimo') {
    const { data: c } = await supabase
      .schema('asadero').from('clients').select('id').eq('full_name', order.client).maybeSingle();
    clientId = c?.id ?? null;
  }

  const total = order.items.reduce((sum, i) => sum + Number(i.product.price) * i.quantity, 0);

  const orderPayload = {
    order_number: order.orderNumber || `CMD-${order.id}`,
    table_id: tableId,
    client_id: clientId,
    waiter_id: order.waiterId || null,
    order_type: 'dine_in',
    status: order.status || 'pending',
    payment_method: order.paymentMethod || 'cash',
    subtotal: total,
    total,
    tip: order.tip || 0,
    notes: order.notes || ''
  };

  let saved;
  if (order.id && order.id < 1000000 && order.orderNumber) {
    const { data, error } = await supabase
      .schema('asadero').from('orders').update(orderPayload).eq('id', order.id).select();
    if (error) throw error;
    saved = data[0];
  } else {
    const { data, error } = await supabase
      .schema('asadero').from('orders').insert([orderPayload]).select();
    if (error) throw error;
    saved = data[0];
  }

  // Actualizar detalle sin borrar-todo (preserva created_at y el orden de llegada)
  const orderId = saved.id;
  const existingItems = order.items.filter(i => typeof i.id === 'number');
  const newItems = order.items.filter(i => typeof i.id !== 'number');
  const keepIds = new Set(existingItems.map(i => i.id));

  const { data: currentRows } = await supabase
    .schema('asadero')
    .from('orders_detail')
    .select('id')
    .eq('order_id', orderId);

  const removedIds = (currentRows || []).map(r => r.id).filter(id => !keepIds.has(id));
  if (removedIds.length > 0) {
    const { error: delErr } = await supabase
      .schema('asadero')
      .from('orders_detail')
      .delete()
      .in('id', removedIds);
    if (delErr) throw delErr;
  }

  for (const i of existingItems) {
    const unitPrice = Number(i.unitPrice ?? i.product.price);
    const { error: upErr } = await supabase
      .schema('asadero')
      .from('orders_detail')
      .update({
        quantity: i.quantity,
        subtotal: unitPrice * i.quantity,
        selected_options: i.selectedOptions || i.selectedModifiers || [],
        notes: i.notes || '',
        status: i.status || 'pending',
        pricing_tier: i.pricingTier || 'single',
        updated_at: new Date().toISOString(),
      })
      .eq('id', i.id)
      .eq('order_id', orderId);
    if (upErr) throw upErr;
  }

  const details = newItems.map(i => ({
    order_id: orderId,
    product_id: i.product.id,
    pricing_tier: i.pricingTier || 'single',
    quantity: i.quantity,
    unit_price: Number(i.unitPrice ?? i.product.price),
    subtotal: Number(i.unitPrice ?? i.product.price) * i.quantity,
    selected_options: i.selectedOptions || i.selectedModifiers || [],
    notes: i.notes || '',
    status: i.status || 'pending',
    destination: i.product.type === 'bebida' ? 'bar' : 'kitchen'
  }));

  if (details.length > 0) {
    const { error: dErr } = await supabase.schema('asadero').from('orders_detail').insert(details);
    if (dErr) throw dErr;
  }

  return saved;
}

export async function updateOrderStatus(id, status, tip = 0, paymentMethod = null) {
  const payload = { status, tip };
  if (paymentMethod) payload.payment_method = paymentMethod;
  const { error } = await supabase
    .schema('asadero')
    .from('orders')
    .update(payload)
    .eq('id', id);
  if (error) throw error;
}

export async function setTableStatus(tableName, status) {
  if (!tableName) return;
  const { error } = await supabase
    .schema('asadero')
    .from('tables')
    .update({ status })
    .eq('name', tableName);
  if (error) console.warn('No se pudo actualizar estado de mesa:', error);
}

// Marca la orden como pagada y libera la mesa
export async function payOrder(id, { tip = 0, paymentMethod = 'cash', amountReceived = null, change = null, tableName = null }) {
  const payload = {
    status: 'pagado',
    tip,
    payment_method: paymentMethod,
    paid_at: new Date().toISOString(),
    amount_received: amountReceived,
    change,
  };
  const { error } = await supabase.schema('asadero').from('orders').update(payload).eq('id', id);
  if (error) throw error;
  await setTableStatus(tableName, 'available');
}

// Cancela la orden (requiere PIN validado en servidor por la Edge Function cancel-order)
export async function cancelOrder(id, { reason, by, tableName = null, pin }) {
  const { data, error } = await supabase.functions.invoke('cancel-order', {
    body: { id, reason: reason || null, by: by || null, tableName: tableName || null, pin },
  });
  if (error) throw new Error(error.message || 'Error al cancelar la orden.');
  if (data?.error) throw new Error(data.error);
  if (!data?.success) throw new Error('No se pudo cancelar la orden.');
}

// Elimina un ítem de la orden y recalcula totales
export async function removeOrderItem(orderId, detailId) {
  const { error: delErr } = await supabase
    .schema('asadero')
    .from('orders_detail')
    .delete()
    .eq('id', detailId);
  if (delErr) throw delErr;

  const { data: remaining } = await supabase
    .schema('asadero')
    .from('orders_detail')
    .select('subtotal')
    .eq('order_id', orderId);

  const total = (remaining || []).reduce((s, d) => s + Number(d.subtotal || 0), 0);
  await supabase.schema('asadero').from('orders').update({ subtotal: total, total }).eq('id', orderId);
}

// Llama a la Edge Function clip-charge (adjunta el token del usuario automáticamente)
async function invokeClip(body) {
  const { data, error } = await supabase.functions.invoke('clip-charge', { body });
  if (error) {
    // Extrae el mensaje de error devuelto por la función
    let detail = error.message;
    try {
      const ctx = error.context;
      if (ctx && typeof ctx.json === 'function') {
        const j = await ctx.json();
        detail = j?.error || j?.raw || j?.message || detail;
      }
    } catch { /* ignore */ }
    throw new Error(detail || 'Error al llamar clip-charge');
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

// Crea una intención de cobro en la terminal Clip (PinPad)
export async function clipCharge(amount, reference, serialNumberPos, orderId) {
  const body = { amount, reference };
  if (serialNumberPos) body.serial_number_pos = serialNumberPos;
  if (orderId !== undefined && orderId !== null) body.order_id = orderId;
  return invokeClip(body);
}

// Consulta el último intento de pago de una terminal (cuando no hay pinpadRequestId)
export async function getClipLatest(serialNumberPos) {
  return invokeClip({ action: 'latest', serial_number_pos: serialNumberPos });
}

// Consulta el estado de un pago PinPad
export async function getClipStatus(pinpadRequestId) {
  return invokeClip({ action: 'status', pinpadRequestId });
}

// Poll hasta que el pago PinPad llegue a un estado final (APPROVED/REJECTED/CANCELED)
export async function pollClipStatus(pinpadRequestId, { intervalMs = 2000, timeoutMs = 180000 } = {}) {
  const start = Date.now();
  let last = null;
  while (Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, intervalMs));
    const res = await getClipStatus(pinpadRequestId);
    last = res;
    const status = String(res?.status || '').toUpperCase();
    if (status === 'APPROVED' || status === 'REJECTED' || status === 'CANCELED') return res;
  }
  return last;
}

// Lista los dispositivos/seriales Clip de la cuenta
export async function getClipDevices() {
  return invokeClip({ action: 'devices' });
}

// ==========================================
// USUARIOS (Auth + asadero.users)
// ==========================================

export async function getRoles() {
  const { data, error } = await supabase
    .schema('asadero')
    .from('roles')
    .select('*')
    .order('id', { ascending: true });
  if (error) {
    console.error('Error al consultar roles:', error);
    throw error;
  }
  return data || [];
}

export async function getUsers() {
  const { data, error } = await supabase
    .schema('asadero')
    .rpc('list_users');
  if (error) {
    console.error('Error al consultar usuarios:', error);
    throw error;
  }
  return data || [];
}

export async function setUserActive(id, active) {
  const { error } = await supabase
    .schema('asadero')
    .rpc('set_user_active', { uid: id, active });
  if (error) throw error;
}

export async function updateUser(id, { full_name, phone, role_id, employee_code }) {
  const { error } = await supabase
    .schema('asadero')
    .rpc('update_user', {
      uid: id,
      p_full_name: full_name,
      p_phone: phone ?? null,
      p_role_id: role_id,
      p_employee_code: employee_code ?? null,
    });
  if (error) throw error;
}

export async function deleteUser(id) {
  const { error } = await supabase
    .schema('asadero')
    .rpc('delete_user', { uid: id });
  if (error) throw error;
}

export async function createUser(payload) {
  const { data, error } = await supabase.functions.invoke('admin-users', {
    body: payload,
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function getConfig() {
  const { data, error } = await supabase
    .schema('asadero')
    .from('app_config')
    .select('key, value');
  if (error) throw error;
  const out = {};
  (data || []).forEach((row) => {
    try {
      out[row.key] = row.value;
    } catch {
      out[row.key] = row.value;
    }
  });
  return out;
}

export async function setConfig(key, value) {
  const { error } = await supabase
    .schema('asadero')
    .from('app_config')
    .upsert({ key, value: typeof value === 'string' ? value : JSON.stringify(value), updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw error;
}

// Subir imagen de categoría al bucket category-images
export async function uploadCategoryImage(file) {
  const ext = (file.name?.split('.').pop() || 'jpg').toLowerCase();
  const path = `categories/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage
    .from('category-images')
    .upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from('category-images').getPublicUrl(path);
  return data.publicUrl;
}

// Actualizar categoría (nombre e imagen)
export async function updateCategory(id, { name, image_url, display_order }) {
  const updates = { name, image_url };
  if (display_order != null) updates.display_order = Number(display_order);
  const { data, error } = await supabase
    .schema('asadero')
    .from('categories')
    .update(updates)
    .eq('id', id)
    .select();
  if (error) throw error;
  return data[0];
}
