import { useState, useMemo, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import Dropdown from './Dropdown';
import { getCategories, getProducts, getClients, createClient as apiCreateClient, getStaff, getTables, getNextOrderNumber, normalizeOptionGroups, flattenSelection, buildStructuredSelection } from '../services/restaurantService';
import Swal from 'sweetalert2';
import { 
  Search, 
  Plus, 
  Minus, 
  Trash2, 
  Lock, 
  UserPlus, 
  ShoppingBag, 
  Send, 
  AlertTriangle, 
  X, 
  Check, 
  Edit3
} from 'lucide-react';

const formatQtyUnit = (qty, unit) => {
  const q = Number(qty);
  const u = (unit || '').toLowerCase();
  if (u.includes('gram')) {
    if (q === 500) return '1/2 kg';
    if (q >= 1000 && q % 1000 === 0) return `${q / 1000} kg`;
    if (q >= 1000) return `${(q / 1000).toFixed(2).replace(/\.00$/, '')} kg`;
  }
  return `${qty} ${unit || ''}`.trim();
};

export default function OrderEditor({ orderToEdit, activeOrders = [], onSave, onCancel }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'administrativo';
  const canEditLocked = false;

  // Estados de datos de Supabase
  const [categoriesList, setCategoriesList] = useState([]);
  const [productsList, setProductsList] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [tablesList, setTablesList] = useState([]);

  // Datos Generales
  const [table, setTable] = useState(orderToEdit ? orderToEdit.table : 'Mesa 1');
  const [waiterId, setWaiterId] = useState(orderToEdit ? orderToEdit.waiterId : '');
  
  // Clientes
  const [clientsList, setClientsList] = useState([]);
  const [clientSearch, setClientSearch] = useState(orderToEdit?.client || '');
  const [clientPhone, setClientPhone] = useState(orderToEdit?.clientPhone || '');
  const [selectedClient, setSelectedClient] = useState(
    orderToEdit?.client ? { name: orderToEdit.client, phone: orderToEdit.clientPhone } : null
  );
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const [showQuickRegister, setShowQuickRegister] = useState(false);
  const [newQuickName, setNewQuickName] = useState('');
  const [newQuickPhone, setNewQuickPhone] = useState('');

  // Navegación de Catálogo (Búsqueda y Categorías)
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchProductQuery, setSearchProductQuery] = useState('');

  // Ítems de la Orden
  const [orderItems, setOrderItems] = useState(
    orderToEdit ? JSON.parse(JSON.stringify(orderToEdit.items)) : []
  );
  const initialItemsRef = useRef(orderToEdit ? JSON.parse(JSON.stringify(orderToEdit.items)) : []);

  // Cargar datos reales de Supabase al montar
  useEffect(() => {
    async function fetchDatabaseData() {
      try {
        const [cats, prods, staff, tables, clients] = await Promise.all([
          getCategories(),
          getProducts(),
          getStaff(),
          getTables(),
          getClients()
        ]);
        setCategoriesList(cats);
        setProductsList(prods);
        setStaffList(staff);
        setTablesList(tables);
        setClientsList(clients);

        if (!waiterId && staff.length > 0) {
          const selfWaiter = user?.role === 'mesero'
            ? staff.find(s => String(s.id) === String(user.id))
            : null;
          const defaultWaiter = selfWaiter || staff.find(s => s.role === 'mesero') || staff[0];
          setWaiterId(defaultWaiter.id);
        }
      } catch (err) {
        console.error('Error al cargar datos en OrderEditor:', err);
      }
    }
    fetchDatabaseData();
  }, []);

  // Modal para Configurar Producto antes de Agregar / Modificar
  const [modalProduct, setModalProduct] = useState(null);
  const [modalModifiers, setModalModifiers] = useState([]);
  const [modalNotes, setModalNotes] = useState('');
  const [modalQuantity, setModalQuantity] = useState(1);
  const [modalPricingTier, setModalPricingTier] = useState('single');
  const [editingItemId, setEditingItemId] = useState(null);

  // Modal de Advertencia / Autorización para ítem en proceso o finalizado
  const [blockedItemAlert, setBlockedItemAlert] = useState(null);
  const [adminPin, setAdminPin] = useState('');
  const [pinError, setPinError] = useState(false);

  // Filtrar solo meseros activos
  const activeWaiters = useMemo(() => {
    const list = staffList.length > 0 ? staffList : [];
    return list.filter(s => s.role === 'mesero' && s.active !== false);
  }, [staffList]);

  // Mesas en uso (orden no cobrada) según las órdenes activas
  const tablesInUse = useMemo(() => {
    const set = new Set();
    activeOrders.forEach(o => {
      if (o.status === 'pendiente' || o.status === 'en_proceso') {
        if (o.table) set.add(o.table);
      }
    });
    return set;
  }, [activeOrders]);

  // Opciones de mesas agrupadas: Disponibles y Ocupadas (pero sin limitar selección)
  const tableGroups = useMemo(() => {
    const disponibles = [];
    const ocupadas = [];
    tablesList.forEach(t => {
      const inUse = tablesInUse.has(t.name);
      const opt = {
        value: t.name,
        label: t.name,
        description: t.area || '',
        badge: inUse ? 'En uso' : 'Libre',
        badgeClass: inUse ? 'badge-warning' : 'badge-success',
      };
      if (inUse) ocupadas.push(opt);
      else disponibles.push(opt);
    });
    return [
      { label: 'Disponibles', options: disponibles.sort((a, b) => a.label.localeCompare(b.label)) },
      { label: 'Ocupadas', options: ocupadas.sort((a, b) => a.label.localeCompare(b.label)) }
    ];
  }, [tablesList, tablesInUse]);

  const waiterOptions = useMemo(
    () => activeWaiters.map(w => ({ value: w.id, label: w.name, description: w.code })),
    [activeWaiters]
  );

  // Filtrar productos según categoría o búsqueda
  const filteredProducts = useMemo(() => {
    if (searchProductQuery.trim()) {
      return productsList.filter(p => 
        p.name.toLowerCase().includes(searchProductQuery.toLowerCase())
      );
    }
    if (selectedCategory) {
      return productsList.filter(p => p.category === selectedCategory.id);
    }
    return [];
  }, [searchProductQuery, selectedCategory, productsList]);

  // Autocompletado de Clientes (filtra la lista ya consultada a la BD)
  const matchedClients = useMemo(() => {
    if (!clientSearch.trim()) return clientsList.slice(0, 5);
    return clientsList.filter(c =>
      c.name.toLowerCase().includes(clientSearch.toLowerCase()) ||
      (c.phone && c.phone.includes(clientSearch))
    );
  }, [clientSearch, clientsList]);

  // Búsqueda de clientes en la BD (debounce) mientras el dropdown está abierto
  useEffect(() => {
    if (!showClientDropdown) return;
    const handle = setTimeout(async () => {
      try {
        const results = await getClients(clientSearch.trim());
        setClientsList(results);
      } catch (err) {
        console.error('Error al buscar clientes:', err);
      }
    }, 300);
    return () => clearTimeout(handle);
  }, [clientSearch, showClientDropdown]);

  // Manejo de Registro Rápido (persiste en la BD)
  const handleQuickRegister = async (e) => {
    e.preventDefault();
    if (!newQuickName.trim()) return;
    try {
      const client = await apiCreateClient(newQuickName.trim(), newQuickPhone.trim());
      setClientsList(prev => [client, ...prev]);
      setSelectedClient(client);
      setClientSearch(client.name);
      setClientPhone(client.phone || '');
      setShowQuickRegister(false);
      setShowClientDropdown(false);
      setNewQuickName('');
      setNewQuickPhone('');
    } catch (err) {
      console.error('Error al registrar cliente:', err);
      alert('No se pudo registrar el cliente. Intenta de nuevo.');
    }
  };

  const handleSetAnonymous = () => {
    const anon = { name: clientSearch.trim() || 'Anónimo', phone: '' };
    setSelectedClient(anon);
    setClientSearch(anon.name);
    setClientPhone('');
    setShowClientDropdown(false);
  };

  // Abrir modal de configuración al dar clic sobre un producto
  const handleOpenAddModal = (product) => {
    setEditingItemId(null);
    setModalProduct(product);
    setModalQuantity(1);
    setModalNotes('');
    setModalPricingTier('single');
    // Inicializar con los valores por defecto de cada grupo
    const groups = normalizeOptionGroups(product.optionGroups || product.availableModifiers);
    const defaults = groups.flatMap(g => g.choices.filter(c => c.default).map(c => c.label));
    setModalModifiers(defaults);
  };

  // Abrir modal para editar configuración de un ítem ya agregado
  const handleOpenEditItemModal = (item) => {
    if (item.status === 'en_proceso' || item.status === 'finalizado') return;
    setEditingItemId(item.id);
    const catalogProduct = productsList.find(p => String(p.id) === String(item.product.id));
    const base = catalogProduct || {};
    setModalProduct({
      ...base,
      ...item.product,
      optionGroups: item.product.optionGroups || base.optionGroups,
      availableModifiers: item.product.availableModifiers || base.availableModifiers,
    });
    setModalQuantity(item.quantity || 1);
    setModalNotes(item.notes || '');
    setModalPricingTier(item.pricingTier || 'single');
    setModalModifiers(flattenSelection(
      item.selectedOptions?.length ? item.selectedOptions : item.selectedModifiers
    ));
  };

  const modalUnitPrice = modalProduct
    ? (modalPricingTier === 'order' && modalProduct.order_price
        ? Number(modalProduct.order_price)
        : Number(modalProduct.single_price ?? modalProduct.price))
    : 0;

  // Seleccionar una opción respetando single/multiple del grupo
  const handleSelectChoice = (group, choice) => {
    const groupLabels = group.choices.map(c => c.label);
    const withoutGroup = modalModifiers.filter(l => !groupLabels.includes(l));
    if (group.type === 'single') {
      setModalModifiers([...withoutGroup, choice.label]);
    } else if (modalModifiers.includes(choice.label)) {
      setModalModifiers(modalModifiers.filter(l => l !== choice.label));
    } else {
      setModalModifiers([...modalModifiers, choice.label]);
    }
  };

  // Validar grupos requeridos antes de guardar el ítem
  const missingRequired = (() => {
    if (!modalProduct) return [];
    const groups = normalizeOptionGroups(modalProduct.optionGroups || modalProduct.availableModifiers);
    return groups
      .filter(g => g.required && !g.choices.some(c => modalModifiers.includes(c.label)))
      .map(g => g.name);
  })();

  // Guardar desde el modal a la orden
  const handleSaveModalItem = () => {
    if (missingRequired.length > 0) {
      alert(`Selecciona al menos una opción en: ${missingRequired.join(', ')}`);
      return;
    }
    const groups = normalizeOptionGroups(modalProduct.optionGroups || modalProduct.availableModifiers);
    const selectedOptions = buildStructuredSelection(groups, modalModifiers);
    const pricedProduct = { ...modalProduct, price: modalUnitPrice };
    if (editingItemId) {
      // Modificar existente
      setOrderItems(prev => prev.map(item => {
        if (item.id === editingItemId) {
          return {
            ...item,
            product: pricedProduct,
            quantity: modalQuantity,
            pricingTier: modalPricingTier,
            unitPrice: modalUnitPrice,
            selectedModifiers: modalModifiers,
            selectedOptions,
            notes: modalNotes
          };
        }
        return item;
      }));
    } else {
      // Agregar nuevo ítem a la orden
      const newItem = {
        id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        product: pricedProduct,
        quantity: modalQuantity,
        pricingTier: modalPricingTier,
        unitPrice: modalUnitPrice,
        selectedModifiers: modalModifiers,
        selectedOptions,
        notes: modalNotes,
        status: 'pendiente' // Por defecto pendiente
      };
      setOrderItems(prev => [...prev, newItem]);
    }
    setModalProduct(null);
    setEditingItemId(null);
  };

  // Actualizar cantidad directa en la card
  const updateQuantity = (item, delta) => {
    if (item.status === 'en_proceso' || item.status === 'finalizado') return;
    const nextQty = item.quantity + delta;
    if (nextQty <= 0) {
      handleRequestDelete(item);
      return;
    }
    setOrderItems(prev => prev.map(i => i.id === item.id ? { ...i, quantity: nextQty } : i));
  };

  // Actualizar notas de texto libre directamente dentro de la card
  const updateItemNotes = (itemId, notes) => {
    setOrderItems(prev => prev.map(i => {
      if (i.id !== itemId) return i;
      if (i.status === 'en_proceso' || i.status === 'finalizado') return i;
      return { ...i, notes };
    }));
  };

  // Manejo de eliminación con regla de negocio:
  // Si es administrador o está 'pendiente', se elimina directamente sin pedir autorización.
  // Si es mesero y está 'en_proceso' o 'finalizado', se requiere autorización de administrador.
  const handleRequestDelete = (item) => {
    if (!canEditLocked && (item.status === 'en_proceso' || item.status === 'finalizado')) {
      setBlockedItemAlert(item);
      setAdminPin('');
      setPinError(false);
    } else {
      // Admin o Pendiente: eliminación directa libre
      executeDeletion(item.id);
    }
  };

  const handleConfirmAdminAuth = (e) => {
    e.preventDefault();
    if (adminPin === '1234' || adminPin.toLowerCase() === 'admin') {
      executeDeletion(blockedItemAlert.id);
      setBlockedItemAlert(null);
    } else {
      setPinError(true);
    }
  };

  const executeDeletion = (itemId) => {
    setOrderItems(prev => prev.filter(i => i.id !== itemId));
  };

  // Guardar Orden
  const newOrderForPrint = async () => {
    const waiter = staffList.find(s => String(s.id) === String(waiterId));
    let orderNumber = orderToEdit ? orderToEdit.orderNumber : undefined;
    if (!orderNumber) {
      try {
        orderNumber = await getNextOrderNumber();
        console.log('[OrderEditor] orderNumber generado:', orderNumber);
      } catch (e) {
        console.error('Error generando número de orden:', e);
        orderNumber = `CMD-${Date.now()}`.slice(-12);
      }
    }
    const orderObj = {
      id: orderToEdit ? orderToEdit.id : undefined,
      orderNumber,
      table,
      clientId: selectedClient?.id || null,
      client: selectedClient?.name || clientSearch || 'Anónimo',
      clientPhone: selectedClient?.phone || clientPhone || '',
      waiterId: waiterId,
      waiterName: waiter ? waiter.name : 'Mesero General',
      status: orderToEdit ? orderToEdit.status : 'pendiente',
      items: orderItems,
      createdAt: new Date().toISOString()
    };
    console.log('[OrderEditor] orden a guardar:', orderObj);
    return orderObj;
  };

  const handleSaveOrder = async () => {
    if (orderItems.length === 0) {
      await Swal.fire({
        icon: 'warning',
        title: 'Orden vacía',
        text: 'Agrega al menos un producto a la orden.',
        confirmButtonColor: 'var(--primary)',
        customClass: { popup: 'swal-dark' }
      });
      return;
    }
    try {
      const order = await newOrderForPrint();
      console.log('[OrderEditor] llamando onSave con:', order);
      onSave(order, initialItemsRef.current);
    } catch (e) {
      console.error('Error al preparar orden:', e);
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Error al preparar la orden para guardar: ' + e.message,
        confirmButtonColor: 'var(--primary)',
        customClass: { popup: 'swal-dark' }
      });
    }
  };

  const itemsChanged = () => {
    const initial = initialItemsRef.current || [];
    if (initial.length !== orderItems.length) return true;
    for (let i = 0; i < initial.length; i++) {
      const a = initial[i];
      const b = orderItems[i];
      if (a.id !== b.id) return true;
      if (a.product?.id !== b.product?.id) return true;
      if (a.quantity !== b.quantity) return true;
      if (JSON.stringify(a.selectedModifiers) !== JSON.stringify(b.selectedModifiers)) return true;
      if (a.notes !== b.notes) return true;
      if (a.pricingTier !== b.pricingTier) return true;
      if (a.unitPrice !== b.unitPrice) return true;
    }
    return false;
  };

  const handleCancel = () => {
    const hasItems = orderItems.length > 0;
    const changed = orderToEdit ? itemsChanged() : hasItems;
    if (!changed) {
      onCancel();
      return;
    }
    Swal.fire({
      title: '¿Descartar cambios?',
      text: 'Se perderán los productos agregados o modificados.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, descartar',
      cancelButtonText: 'Continuar editando',
      confirmButtonColor: 'var(--danger, #ef4444)',
      cancelButtonColor: 'var(--primary)',
      customClass: { popup: 'swal-dark' }
    }).then((result) => {
      if (result.isConfirmed) {
        onCancel();
      }
    });
  };

  // Cálculos de totales
  const totalAmount = useMemo(() => {
    return orderItems.reduce((acc, curr) => acc + (curr.product.price * curr.quantity), 0);
  }, [orderItems]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)', overflow: 'visible' }}>
      
      {/* 1. BARRA SUPERIOR: ENCABEZADO Y DATOS GENERALES */}
      <div className="card" style={{ padding: '12px 18px', marginBottom: '12px', borderRadius: '12px', flexShrink: 0, position: 'sticky', top: 0, zIndex: 50, background: 'var(--surface)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button className="btn" style={{ padding: '6px 10px', background: 'var(--danger, #ef4444)', color: '#fff', border: 'none' }} onClick={handleCancel}>
              <X size={16} /> Cancelar
            </button>
            <h2 style={{ margin: 0, fontSize: '1.2rem' }}>
              {orderToEdit ? `Editar Orden #${orderToEdit.id}` : 'Nueva Orden'}
            </h2>
          </div>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <div style={{ textAlign: 'right' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Total Orden:</span>
              <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--success)' }}>${totalAmount}</div>
            </div>
            <button className="btn btn-primary" onClick={handleSaveOrder} style={{ padding: '8px 18px' }}>
              <Send size={16} /> Guardar Orden
            </button>
          </div>
        </div>

        {/* CAMPOS GENERALES: CLIENTE, MESA, MESERO */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr', gap: '14px' }}>
          {/* Autocompletado de Cliente */}
          <div style={{ position: 'relative' }}>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
              CLIENTE (Fidelización & Promociones)
            </label>
            <div style={{ display: 'flex', gap: '6px' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <input 
                  className="input-base" 
                  style={{ padding: '8px 12px', fontSize: '0.9rem', paddingRight: (selectedClient?.phone || clientSearch) ? '72px' : '12px' }}
                  placeholder="Nombre o teléfono del cliente..."
                  value={clientSearch}
                  onFocus={() => setShowClientDropdown(true)}
                  onChange={(e) => {
                    setClientSearch(e.target.value);
                    setShowClientDropdown(true);
                  }}
                />
                {selectedClient?.phone && (
                  <span style={{ position: 'absolute', right: '38px', top: '50%', transform: 'translateY(-50%)', fontSize: '0.75rem', color: 'var(--primary)', background: 'rgba(139,92,246,0.15)', padding: '2px 6px', borderRadius: '4px' }}>
                    Tel: {selectedClient.phone}
                  </span>
                )}
                {(clientSearch || selectedClient) && (
                  <button
                    type="button"
                    onClick={() => { setSelectedClient(null); setClientSearch(''); setClientPhone(''); setShowClientDropdown(false); }}
                    title="Quitar cliente"
                    style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
              <button 
                type="button" 
                className="btn btn-outline" 
                style={{ padding: '8px 12px' }} 
                title="Registro Rápido de Cliente"
                onClick={() => setShowQuickRegister(true)}
              >
                <UserPlus size={16} />
              </button>
            </div>

            {/* Dropdown de Clientes */}
            {showClientDropdown && (
              <div 
                style={{ 
                  position: 'absolute', 
                  top: '100%', 
                  left: 0, 
                  right: 0, 
                  zIndex: 60, 
                  background: 'var(--surface)', 
                  border: '1px solid var(--border)', 
                  borderRadius: '8px', 
                  boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
                  marginTop: '4px',
                  maxHeight: '220px',
                  overflowY: 'auto'
                }}
              >
                <div style={{ padding: '6px 10px', fontSize: '0.75rem', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>Clientes coincidentes</span>
                  <span style={{ cursor: 'pointer', color: 'var(--primary)' }} onClick={() => setShowClientDropdown(false)}>Cerrar ✕</span>
                </div>
                {matchedClients.map(c => (
                  <div 
                    key={c.id} 
                    style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.03)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                    onClick={() => {
                      setSelectedClient(c);
                      setClientSearch(c.name);
                      setClientPhone(c.phone);
                      setShowClientDropdown(false);
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: '0.9rem' }}>{c.name}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{c.phone ? `📱 ${c.phone}` : 'Sin teléfono'}</div>
                    </div>
                    <span className="badge badge-primary" style={{ fontSize: '0.7rem' }}>{c.points} pts</span>
                  </div>
                ))}
                
                <div style={{ padding: '8px', display: 'flex', gap: '6px', background: 'rgba(0,0,0,0.2)' }}>
                  <button type="button" className="btn btn-outline" style={{ flex: 1, fontSize: '0.75rem', padding: '4px 8px' }} onClick={handleSetAnonymous}>
                    👤 Usar como Anónimo
                  </button>
                  <button type="button" className="btn btn-primary" style={{ flex: 1, fontSize: '0.75rem', padding: '4px 8px' }} onClick={() => setShowQuickRegister(true)}>
                    + Nuevo Registro
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Mesa */}
          <div>
            <Dropdown
              label="MESA / UBICACIÓN"
              value={table}
              groups={tableGroups.length > 0 ? tableGroups : [
                { label: 'Disponibles', options: [
                  { value: 'Mesa 1', label: 'Mesa 1', badge: 'Libre', badgeClass: 'badge-success' },
                  { value: 'Barra 1', label: 'Barra 1', badge: 'Libre', badgeClass: 'badge-success' },
                  { value: 'Para Llevar', label: 'Para Llevar', badge: 'Libre', badgeClass: 'badge-success' },
                ]}
              ]}
              onChange={setTable}
              placeholder="Seleccionar mesa"
            />
          </div>

          {/* Mesero Asignado */}
          <div>
            <Dropdown
              label="MESERO (Personal con Permiso Activo)"
              value={waiterId}
              options={waiterOptions}
              onChange={setWaiterId}
              placeholder="Seleccionar mesero"
              emptyText="Sin meseros disponibles"
            />
          </div>
        </div>
      </div>

      {/* 2. CUERPO PRINCIPAL EN 2 COLUMNAS (CATÁLOGO / BUSCADOR IZQ  Y  PRODUCTOS SOLICITADOS DER) */}
      <div style={{ display: 'grid', gridTemplateColumns: '7fr 3fr', gap: '14px', flex: 1, overflow: 'hidden' }}>
        
        {/* COLUMNA IZQUIERDA: BUSCADOR + MOSAICO DE CATEGORÍAS & PRODUCTOS CON IMÁGENES AL 100% */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '16px' }}>
          <div style={{ marginBottom: '12px' }}>
            <div style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input 
                className="input-base" 
                placeholder="Buscar platillo o bebida..."
                style={{ paddingLeft: '34px', fontSize: '0.85rem', padding: '8px 12px 8px 34px' }}
                value={searchProductQuery}
                onChange={(e) => {
                  setSearchProductQuery(e.target.value);
                  if (e.target.value) setSelectedCategory(null);
                }}
                autoComplete="off"
              />
            </div>
          </div>

          {/* Botón para volver a categorías */}
          {selectedCategory && !searchProductQuery && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <button 
                className="btn btn-outline" 
                style={{ padding: '8px 16px', fontSize: '0.9rem', fontWeight: 600 }}
                onClick={() => setSelectedCategory(null)}
              >
                ← Ver Categorías
              </button>
              <strong style={{ fontSize: '0.95rem', color: 'var(--primary)' }}>{selectedCategory.name}</strong>
            </div>
          )}

          {/* VISTA 1: CARDS DE CATEGORÍAS */}
          {!selectedCategory && !searchProductQuery && (
            <div style={{ flex: 1, overflowY: 'auto' }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '8px' }}>Categorías del Menú:</div>
              <div className="menu-grid">
                {categoriesList.map(cat => (
                  <div 
                    key={cat.id} 
                    onClick={() => setSelectedCategory(cat)}
                    style={{ 
                      position: 'relative',
                      height: '120px',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      background: 'var(--surface)',
                      border: '2px solid var(--border)',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                      transition: 'transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease',
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'stretch',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.02)'; e.currentTarget.style.borderColor = 'var(--primary)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.borderColor = 'var(--border)'; }}
                  >
                    {/* Columna izquierda: Imagen de categoría */}
                    <div style={{ 
                      width: '100px', 
                      height: '100%', 
                      position: 'relative',
                      borderRight: '1px solid var(--border)',
                      overflow: 'hidden',
                    }}>
                      {cat.image_url || cat.image ? (
                        <img
                          src={cat.image_url || cat.image}
                          alt={cat.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <div style={{ width: '100%', height: '100%', background: 'rgba(99,102,241,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                          <Plus size={24} />
                        </div>
                      )}
                    </div>

                    {/* Columna derecha: Nombre y productos de la categoría */}
                    <div style={{ flex: 1, padding: '10px 12px', display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0 }}>
                      <h4 style={{ margin: '0 0 4px 0', fontSize: '1.05rem', color: 'var(--text-main)', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '30ch' }}>
                        {cat.name}
                      </h4>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '30ch', display: 'block' }}>
                        {productsList.filter(p => p.category === cat.id).map(p => p.name).join(', ') || 'Sin productos'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* VISTA 2: CARDS DE PRODUCTOS CON IMAGEN DE FONDO 100% */}
          {(selectedCategory || searchProductQuery) && (
            <div style={{ flex: 1, overflowY: 'auto' }}>
              <div className="menu-grid">
                {filteredProducts.map(product => (
                  <div 
                    key={product.id}
                    onClick={() => handleOpenAddModal(product)}
                    style={{ 
                      position: 'relative',
                      height: '150px',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      background: 'var(--surface)',
                      border: '2px solid var(--border)',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                      transition: 'transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease',
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'stretch',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.02)'; e.currentTarget.style.borderColor = 'var(--primary)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.borderColor = 'var(--border)'; }}
                  >
                    {/* Columna izquierda: Imagen */}
                    <div style={{ 
                      width: '110px', 
                      height: '100%', 
                      position: 'relative',
                      borderRight: '1px solid var(--border)',
                      overflow: 'hidden',
                    }}>
                      {product.image ? (
                        <img
                          src={product.image}
                          alt={product.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <div style={{ width: '100%', height: '100%', background: 'rgba(99,102,241,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                          <Plus size={24} />
                        </div>
                      )}
                    </div>

                    {/* Columna derecha: Contenido */}
                    <div style={{ flex: 1, padding: '10px 12px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minWidth: 0 }}>
                      {/* Nombre del producto arriba */}
                      <div style={{ marginBottom: '6px' }}>
                        <h4 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-main)', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {product.name}
                        </h4>
                      </div>

                      {/* Precio + cantidad arriba a la derecha */}
                      <div style={{ 
                        display: 'flex', 
                        justifyContent: 'flex-end', 
                        alignItems: 'center', 
                        gap: '8px',
                        marginBottom: '4px',
                      }}>
                        <span style={{ 
                          background: 'rgba(16,185,129,0.15)', 
                          color: '#34d399', 
                          padding: '2px 8px', 
                          borderRadius: '6px', 
                          fontSize: '0.85rem', 
                          fontWeight: 700,
                          whiteSpace: 'nowrap'
                        }}>
                          {product.single_qty ?? 1} x ${product.single_price ?? product.price}
                        </span>
                        {product.order_price ? (
                          <span style={{ 
                            background: 'rgba(167,139,250,0.15)', 
                            color: '#a78bfa', 
                            padding: '2px 8px', 
                            borderRadius: '6px', 
                            fontSize: '0.75rem', 
                            fontWeight: 600,
                            whiteSpace: 'nowrap'
                          }}>
                            {product.order_qty ?? 1} x ${product.order_price}
                          </span>
                        ) : null}
                      </div>

                      {/* Cocción / Doneness */}
                      {product.doneness && (
                        <div style={{ 
                          display: 'flex', 
                          justifyContent: 'flex-end', 
                          alignItems: 'center', 
                          marginBottom: 'auto',
                        }}>
                          <span style={{ 
                            fontSize: '0.7rem', 
                            color: 'var(--text-muted)', 
                            background: 'rgba(0,0,0,0.3)', 
                            padding: '2px 8px', 
                            borderRadius: '4px'
                          }}>
                            {product.doneness}
                          </span>
                        </div>
                      )}

                      {/* Descripción corta */}
                      <div style={{ 
                        marginTop: 'auto', 
                        paddingTop: '6px',
                        borderTop: '1px solid rgba(0,0,0,0.1)',
                      }}>
                        <p style={{ 
                          margin: 0, 
                          fontSize: '0.78rem', 
                          color: 'var(--text-muted)', 
                          lineHeight: '1.4',
                          display: '-webkit-box',
                          WebkitLineClamp: '2',
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}>
                          {product.short_description || product.description || 'Sin descripción corta disponible.'}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
                {filteredProducts.length === 0 && (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                    No se encontraron productos.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* COLUMNA DERECHA: CARDS DE PRODUCTOS SOLICITADOS (CON IMAGEN DE FONDO Y PANEL DE DETALLES INTEGRADO) */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShoppingBag size={18} color="var(--primary)" /> Productos Solicitados ({orderItems.length})
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              * Eliminación libre solo en estatus 'Pendiente'
            </span>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', paddingRight: '4px' }}>
            {orderItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
                <ShoppingBag size={48} style={{ opacity: 0.3, marginBottom: '12px' }} />
                <p style={{ margin: 0, fontWeight: 500 }}>No hay productos en esta orden aún.</p>
                <small>Selecciona cualquier producto del catálogo a la izquierda para configurarlo.</small>
              </div>
            ) : (
              orderItems.map((item) => {
                const isLocked = !canEditLocked && (item.status === 'en_proceso' || item.status === 'finalizado');
                return (
                  <div 
                    key={item.id}
                    style={{ 
                      position: 'relative',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      backgroundImage: `url(${item.product.image})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                      border: '1px solid rgba(255,255,255,0.1)'
                    }}
                  >
                    {/* Capa de fondo oscura para máxima legibilidad de los controles */}
                    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, rgba(15,23,42,0.95) 0%, rgba(30,41,59,0.92) 100%)' }} />

                    <div style={{ position: 'relative', zIndex: 2, padding: '12px 14px' }}>
                      {/* Cabecera del ítem */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <strong style={{ fontSize: '1rem', color: '#fff' }}>{item.product.name}</strong>
                            <span className={`badge ${
                              item.status === 'pendiente' ? 'badge-warning' : 
                              item.status === 'en_proceso' ? 'badge-primary' : 'badge-success'
                            }`} style={{ fontSize: '0.65rem' }}>
                              {item.status ? item.status.replace('_', ' ') : 'pendiente'}
                            </span>
                          </div>
                          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                            {formatQtyUnit(item.pricingTier === 'order' ? (item.product.order_qty ?? 1) : (item.product.single_qty ?? 1), item.product.unit)} · {item.pricingTier === 'order' ? 'Por orden' : 'Individual'}
                          </span>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <strong style={{ color: 'var(--success)', fontSize: '1.1rem' }}>
                            ${item.product.price * item.quantity}
                          </strong>
                        </div>
                      </div>

                      {/* Modificadores / Opciones seleccionadas */}
                      {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '8px' }}>
                          {item.selectedModifiers.map((mod, idx) => (
                            <span 
                              key={idx} 
                              style={{ 
                                background: 'rgba(139, 92, 246, 0.25)', 
                                color: '#ddd6fe', 
                                fontSize: '0.7rem', 
                                padding: '2px 7px', 
                                borderRadius: '4px',
                                border: '1px solid rgba(139, 92, 246, 0.4)'
                              }}
                            >
                              ✓ {mod}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* PANEL DE DETALLES INTEGRADO DENTRO DE LA CARD (ESPECIFICACIONES PARA COCINA/BARRA) */}
                      <div style={{ marginBottom: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                          <label style={{ fontSize: '0.7rem', color: '#cbd5e1', fontWeight: 500 }}>
                            Detalles para {item.product.type === 'alimento' ? 'Cocina' : 'Barra'}:
                          </label>
                          <button 
                            type="button" 
                            className="btn btn-outline" 
                            style={{ padding: '2px 6px', fontSize: '0.65rem', height: 'auto', opacity: isLocked ? 0.4 : 1 }}
                            disabled={isLocked}
                            onClick={() => handleOpenEditItemModal(item)}
                          >
                            <Edit3 size={10} /> Ajustar Opciones
                          </button>
                        </div>
                        <input 
                          className="input-base" 
                          style={{ padding: '6px 10px', fontSize: '0.8rem', background: 'rgba(0,0,0,0.5)', borderColor: 'rgba(255,255,255,0.1)' }}
                          placeholder="Texto libre (ej. sin sal, término medio, servir al final)..."
                          value={item.notes || ''}
                          disabled={isLocked}
                          onChange={(e) => updateItemNotes(item.id, e.target.value)}
                        />
                      </div>

                      {/* Controles de Cantidad y Botón de Eliminar */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '6px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <button 
                            className="btn btn-outline" 
                            style={{ padding: '2px 8px', height: '26px', opacity: isLocked ? 0.4 : 1 }}
                            disabled={isLocked}
                            onClick={() => updateQuantity(item, -1)}
                          >
                            <Minus size={12} />
                          </button>
                          <span style={{ minWidth: '24px', textAlign: 'center', fontWeight: 600, fontSize: '0.9rem', color: '#fff' }}>
                            {item.quantity}
                          </span>
                          <button 
                            className="btn btn-outline" 
                            style={{ padding: '2px 8px', height: '26px', opacity: isLocked ? 0.4 : 1 }}
                            disabled={isLocked}
                            onClick={() => updateQuantity(item, 1)}
                          >
                            <Plus size={12} />
                          </button>
                        </div>

                        {/* Botón Eliminar: Candado si está en proceso/finalizado, o basurero directo si es pendiente */}
                        <button 
                          className={`btn ${isLocked ? 'btn-danger' : 'btn-outline'}`}
                          style={{ 
                            padding: '4px 10px', 
                            fontSize: '0.75rem', 
                            display: 'flex', 
                            alignItems: 'center', 
                            gap: '5px',
                            color: isLocked ? '#fff' : '#f87171',
                            borderColor: isLocked ? 'transparent' : 'rgba(239,68,68,0.3)'
                          }}
                          onClick={() => handleRequestDelete(item)}
                          title={isLocked ? 'Requiere PIN de Admin para cancelar' : 'Eliminar de orden'}
                        >
                          {isLocked ? <Lock size={12} /> : <Trash2 size={12} />}
                          <span>{isLocked ? 'Bloqueado (Admin)' : 'Eliminar'}</span>
                        </button>
                      </div>

                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>

      {/* MODAL 1: CONFIGURADOR DE PRODUCTO (CHECKBOXES DE MODIFICADORES Y NOTAS LIBRES) */}
      {modalProduct && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 120 }}>
          <div className="card" style={{ width: '100%', maxWidth: '480px', background: 'var(--surface)', borderRadius: '14px', overflow: 'hidden', padding: 0 }}>
            
            {/* Header del modal con imagen de fondo */}
            <div style={{ 
              position: 'relative', 
              height: '110px', 
              backgroundImage: `url(${modalProduct.image})`, 
              backgroundSize: 'cover', 
              backgroundPosition: 'center',
              display: 'flex',
              alignItems: 'flex-end',
              padding: '14px'
            }}>
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(15,23,42,0.95), rgba(15,23,42,0.3))' }} />
              <div style={{ position: 'relative', zIndex: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', width: '100%' }}>
                <div>
                  <span className={`badge ${modalProduct.type === 'alimento' ? 'badge-warning' : 'badge-primary'}`} style={{ fontSize: '0.65rem' }}>
                    {modalProduct.type}
                  </span>
                  <h3 style={{ margin: '4px 0 0 0', fontSize: '1.2rem', color: '#fff' }}>{modalProduct.name}</h3>
                </div>
                <strong style={{ color: 'var(--success)', fontSize: '1.2rem' }}>${modalUnitPrice}</strong>
              </div>
              <button 
                onClick={() => setModalProduct(null)} 
                style={{ position: 'absolute', top: '10px', right: '10px', background: 'rgba(0,0,0,0.5)', border: 'none', color: '#fff', borderRadius: '50%', width: '28px', height: '28px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3 }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '16px' }}>
              {/* Presentación */}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '6px' }}>
                  Presentación:
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className={`btn ${modalPricingTier === 'single' ? 'btn-primary' : 'btn-outline'}`}
                    style={{ flex: 1 }}
                    onClick={() => setModalPricingTier('single')}
                  >
                    Individual · {formatQtyUnit(modalProduct.single_qty ?? 1, modalProduct.unit)} · ${modalProduct.single_price ?? modalProduct.price}
                  </button>
                  {modalProduct.order_price ? (
                    <button
                      type="button"
                      className={`btn ${modalPricingTier === 'order' ? 'btn-primary' : 'btn-outline'}`}
                      style={{ flex: 1 }}
                      onClick={() => setModalPricingTier('order')}
                    >
                      Por orden · {formatQtyUnit(modalProduct.order_qty ?? 1, modalProduct.unit)} · ${modalProduct.order_price}
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Opciones con Checkboxes configurables dinámicamente */}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '8px' }}>
                  Opciones y Modificadores (para {modalProduct.type === 'alimento' ? 'Cocina' : 'Barra'}):
                </label>
                
                {normalizeOptionGroups(modalProduct.optionGroups || modalProduct.availableModifiers).length > 0 ? (
                  normalizeOptionGroups(modalProduct.optionGroups || modalProduct.availableModifiers).map(group => (
                    <div key={group.id} style={{ marginBottom: '12px' }}>
                      <div style={{ fontSize: '0.78rem', color: '#cbd5e1', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <strong>{group.name}</strong>
                        <span className="badge badge-primary" style={{ fontSize: '0.6rem' }}>
                          {group.type === 'single' ? 'Única' : 'Múltiple'}{group.required ? ' · Obligatorio' : ''}
                        </span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                        {group.choices.map(choice => {
                          const isChecked = modalModifiers.includes(choice.label);
                          return (
                            <div
                              key={choice.id}
                              onClick={() => handleSelectChoice(group, choice)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '8px 10px',
                                borderRadius: '8px',
                                background: isChecked ? 'rgba(139, 92, 246, 0.15)' : 'rgba(255,255,255,0.03)',
                                border: isChecked ? '1px solid var(--primary)' : '1px solid var(--border)',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <input
                                type={group.type === 'single' ? 'radio' : 'checkbox'}
                                name={`grp-${group.id}`}
                                checked={isChecked}
                                onChange={() => {}}
                                style={{ cursor: 'pointer', accentColor: 'var(--primary)' }}
                              />
                              <span style={{ fontSize: '0.8rem', color: isChecked ? '#fff' : 'var(--text-muted)' }}>
                                {choice.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                ) : (
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Este producto no cuenta con modificadores predefinidos.</p>
                )}
                {missingRequired.length > 0 && (
                  <p style={{ fontSize: '0.75rem', color: 'var(--danger, #ef4444)', marginTop: '4px' }}>
                    Pendiente: selecciona opción en {missingRequired.join(', ')}.
                  </p>
                )}
              </div>

              {/* Campo de Texto Libre para más detalles */}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
                  Detalles adicionales / Notas especiales:
                </label>
                <input 
                  className="input-base" 
                  placeholder="Ej. Sin sal, salsa bien picosa, servir primero..."
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                  style={{ fontSize: '0.85rem', padding: '8px 12px' }}
                />
              </div>

              {/* Cantidad */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', background: 'rgba(0,0,0,0.2)', padding: '8px 12px', borderRadius: '8px' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Cantidad:</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <button 
                    type="button" 
                    className="btn btn-outline" 
                    style={{ padding: '3px 10px', height: '28px' }}
                    onClick={() => setModalQuantity(Math.max(1, modalQuantity - 1))}
                  >
                    <Minus size={14} />
                  </button>
                  <strong style={{ fontSize: '1rem', minWidth: '24px', textAlign: 'center' }}>{modalQuantity}</strong>
                  <button 
                    type="button" 
                    className="btn btn-outline" 
                    style={{ padding: '3px 10px', height: '28px' }}
                    onClick={() => setModalQuantity(modalQuantity + 1)}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              {/* Botones de acción del modal */}
              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={() => setModalProduct(null)}>
                  Cancelar
                </button>
                <button type="button" className="btn btn-primary" style={{ flex: 1.5 }} onClick={handleSaveModalItem}>
                  <Check size={16} /> {editingItemId ? 'Guardar Cambios' : 'Agregar a Orden'}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* MODAL 2: ALERTA DE AUTORIZACIÓN ADMINISTRATIVA PARA ELIMINAR ÍTEM EN PREPARACIÓN O FINALIZADO */}
      {blockedItemAlert && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 130 }}>
          <div className="card" style={{ width: '100%', maxWidth: '420px', background: 'var(--surface)', border: '1px solid var(--danger)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--danger)', marginBottom: '10px' }}>
              <AlertTriangle size={24} />
              <h3 style={{ margin: 0, fontSize: '1.15rem' }}>Autorización Requerida</h3>
            </div>
            
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '12px', lineHeight: 1.5 }}>
              El producto <strong>{blockedItemAlert.product.name} (x{blockedItemAlert.quantity})</strong> ya se encuentra en estatus: <span className="badge badge-warning" style={{ textTransform: 'uppercase' }}>{blockedItemAlert.status.replace('_', ' ')}</span>.
            </p>
            <p style={{ fontSize: '0.8rem', color: '#cbd5e1', marginBottom: '16px' }}>
              Al estar en preparación o listo, se requiere autorización del Administrador para evitar pérdidas o cancelaciones no justificadas.
            </p>

            <form onSubmit={handleConfirmAdminAuth} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>PIN de Gerente / Administrador:</label>
                <input 
                  type="password"
                  autoFocus
                  className="input-base" 
                  placeholder="Ingresa PIN (Prueba: 1234)" 
                  value={adminPin}
                  onChange={(e) => {
                    setAdminPin(e.target.value);
                    setPinError(false);
                  }}
                />
                {pinError && (
                  <small style={{ color: 'var(--danger)', display: 'block', marginTop: '4px' }}>
                    PIN no válido. Usa '1234'.
                  </small>
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={() => setBlockedItemAlert(null)}>
                  Conservar Producto
                </button>
                <button type="submit" className="btn btn-danger" style={{ flex: 1 }}>
                  Autorizar Cancelación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: REGISTRO RÁPIDO DE CLIENTE */}
      {showQuickRegister && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 125 }}>
          <div className="card" style={{ width: '100%', maxWidth: '380px', background: 'var(--surface)' }}>
            <h3 style={{ margin: '0 0 10px 0', fontSize: '1.1rem' }}>Alta Rápida de Cliente</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '15px' }}>
              Para acumular visitas, promociones y encuestas posteriores.
            </p>
            <form onSubmit={handleQuickRegister} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Nombre Completo *</label>
                <input 
                  className="input-base" 
                  required 
                  placeholder="Ej. Sofía Mendoza" 
                  value={newQuickName} 
                  onChange={(e) => setNewQuickName(e.target.value)} 
                />
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Teléfono (WhatsApp)</label>
                <input 
                  className="input-base" 
                  placeholder="Ej. 5599887766" 
                  value={newQuickPhone} 
                  onChange={(e) => setNewQuickPhone(e.target.value)} 
                />
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={() => setShowQuickRegister(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                  Registrar & Asignar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
