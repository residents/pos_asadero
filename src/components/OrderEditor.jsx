import { useState, useMemo, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import Dropdown from './Dropdown';
import { getCategories, getProducts, getClients, createClient as apiCreateClient, getStaff, getTables, getNextOrderNumber, normalizeOptionGroups, flattenSelection, buildStructuredSelection, cancelOrder } from '../services/restaurantService';
import { getCategoriesOffline, getProductsOffline, getStaffOffline, getTablesOffline, getClientsOffline, cancelOrderOffline } from '../services/offlineService';
import Swal from 'sweetalert2';
import { 
  Search, 
  Plus, 
  Minus, 
  Trash2, 
  Lock, 
  UserPlus, 
  ShoppingBag, 
  Save, 
  AlertTriangle, 
  X, 
  Check, 
  Edit3,
  ChevronDown,
  Utensils,
  Coffee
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

// Calcular el ajuste de precio de un modificador individual sobre un precio base
const getModifierPrice = (modifierLabel, product, basePrice) => {
  if (!modifierLabel || !product) return 0;
  const mods = product.availableModifiers || product.optionGroups || [];
  const flat = Array.isArray(mods) ? mods : [];
  const mod = flat.find(m => m.label === modifierLabel);
  if (!mod) return 0;
  const type = mod.priceType || 'none';
  const extra = Number(mod.priceExtra) || 0;
  switch (type) {
    case 'fixed': return extra;
    case 'percentage': return basePrice * (extra / 100);
    case 'discount-fixed': return -extra;
    case 'discount-percentage': return -(basePrice * (extra / 100));
    default: return 0;
  }
};

// Calcular precio unitario de un ítem incluyendo modificadores
const calculateItemUnitPrice = (item) => {
  if (!item) return 0;
  const basePrice = Number(item.unitPrice || item.product.price || 0);
  const modifiers = item.selectedModifiers || [];
  let modifierAdjustment = 0;
  modifiers.forEach(m => {
    modifierAdjustment += getModifierPrice(m, item.product, basePrice);
  });
  return basePrice + modifierAdjustment;
};

// Calcular total de un ítem (precio unitario con modificadores × cantidad) - legacy, kept for reference
const _calculateItemTotal = (item) => {
  if (!item) return 0;
  return calculateItemUnitPrice(item) * (item.quantity || 1);
};

// Calcular precio de un modificador según presentación (individual u orden)
const getModifierPriceByTier = (mod, product, isOrderTier) => {
  if (!mod || !product) return 0;
  const type = mod.priceType || 'none';
  const singleExtra = Number(mod.single_priceExtra ?? mod.priceExtra) || 0;
  const orderExtra = Number(mod.order_priceExtra ?? mod.priceExtra) || 0;
  const extra = isOrderTier ? orderExtra : singleExtra;
  const basePrice = isOrderTier 
    ? Number(product.order_price || 0) 
    : Number(product.single_price || product.price || 0);
  
  switch (type) {
    case 'fixed': return extra;
    case 'percentage': return basePrice * (extra / 100);
    case 'discount-fixed': return -extra;
    case 'discount-percentage': return -(basePrice * (extra / 100));
    default: return 0;
  }
};

// Calcular total de un ítem con lógica de optimización individual → orden
const calculateItemTotalWithTierLogic = (item, product) => {
  if (!item || !product) return 0;
  
  const quantity = Number(item.quantity) || 1;
  const pricingTier = item.pricingTier || 'single';
  const singlePrice = Number(product.single_price || product.price || 0);
  const orderPrice = Number(product.order_price || 0);
  const orderQty = Number(product.order_qty || 0);
  const modifiers = item.selectedModifiers || [];
  
  // Obtener objetos de modificadores completos
  const modObjects = modifiers.map(label => {
    const mods = product.availableModifiers || product.optionGroups || [];
    const flat = Array.isArray(mods) ? mods : [];
    return flat.find(m => m.label === label);
  }).filter(Boolean);
  
  if (pricingTier === 'order') {
    // Todo se cobra a precio orden
    const baseTotal = orderPrice * quantity;
    const modTotal = modObjects.reduce((sum, mod) => 
      sum + getModifierPriceByTier(mod, product, true) * quantity, 0);
    return baseTotal + modTotal;
  }
  
  // pricingTier === 'single'
  if (quantity === 1) {
    // Una sola unidad: precio individual + mods individual
    const baseTotal = singlePrice;
    const modTotal = modObjects.reduce((sum, mod) => 
      sum + getModifierPriceByTier(mod, product, false), 0);
    return baseTotal + modTotal;
  }
  
  // Cantidad > 1 en presentación individual
  if (orderPrice > 0 && orderQty > 0) {
    // Optimización: agrupar en órdenes completas
    const ordenesCompletas = Math.floor(quantity / orderQty);
    const restantesIndividuales = quantity % orderQty;
    const unidadesEnOrden = ordenesCompletas * orderQty;
    
    // Precio base optimizado
    const baseTotal = (orderPrice * ordenesCompletas) + (singlePrice * restantesIndividuales);
    
    // Modificadores: precio orden para unidades en grupos completos, individual para el resto
    const modTotal = modObjects.reduce((sum, mod) => {
      const modOrderPrice = getModifierPriceByTier(mod, product, true);
      const modSinglePrice = getModifierPriceByTier(mod, product, false);
      return sum + (modOrderPrice * unidadesEnOrden) + (modSinglePrice * restantesIndividuales);
    }, 0);
    
    return baseTotal + modTotal;
  }
  
  // Sin precio orden o sin order_qty: todo individual
  const baseTotal = singlePrice * quantity;
  const modTotal = modObjects.reduce((sum, mod) => 
    sum + getModifierPriceByTier(mod, product, false) * quantity, 0);
  return baseTotal + modTotal;
};

// Helper para generar texto de desglose para el panel expandido
const _getItemBreakdownText = (item, product) => {
  if (!item || !product) return '';
  
  const quantity = Number(item.quantity) || 1;
  const pricingTier = item.pricingTier || 'single';
  const singlePrice = Number(product.single_price || product.price || 0);
  const orderPrice = Number(product.order_price || 0);
  const orderQty = Number(product.order_qty || 0);
  const modifiers = item.selectedModifiers || [];
  
  const modObjects = modifiers.map(label => {
    const mods = product.availableModifiers || product.optionGroups || [];
    const flat = Array.isArray(mods) ? mods : [];
    return flat.find(m => m.label === label);
  }).filter(Boolean);
  
  const money = (n) => `$${Number(n).toFixed(2)}`;
  let lines = [];
  
  if (pricingTier === 'order') {
    lines.push(`Presentación: Por orden`);
    lines.push(`Cantidad: ${quantity}`);
    lines.push(`Desglose base: ${quantity} × ${money(orderPrice)} (Orden) = ${money(orderPrice * quantity)}`);
  } else {
    lines.push(`Presentación: Individual`);
    lines.push(`Cantidad: ${quantity}`);
    if (quantity > 1 && orderPrice > 0 && orderQty > 0) {
      const ordenesCompletas = Math.floor(quantity / orderQty);
      const restantesIndividuales = quantity % orderQty;
      if (ordenesCompletas > 0) {
        lines.push(`Desglose base: ${ordenesCompletas} × ${money(orderPrice)} (Orden de ${orderQty}) + ${restantesIndividuales} × ${money(singlePrice)} (Individual) = ${money(orderPrice * ordenesCompletas + singlePrice * restantesIndividuales)}`);
      } else {
        lines.push(`Desglose base: ${quantity} × ${money(singlePrice)} (Individual) = ${money(singlePrice * quantity)}`);
      }
    } else {
      lines.push(`Desglose base: ${quantity} × ${money(singlePrice)} (Individual) = ${money(singlePrice * quantity)}`);
    }
  }
  
  if (modObjects.length > 0) {
    let modLines = [];
    modObjects.forEach(mod => {
      if (pricingTier === 'order') {
        const modPrice = getModifierPriceByTier(mod, product, true);
        if (modPrice !== 0) {
          modLines.push(`${quantity} × ${money(modPrice)} (Orden) = ${money(modPrice * quantity)}`);
        }
      } else if (quantity > 1 && orderPrice > 0 && orderQty > 0) {
        const ordenesCompletas = Math.floor(quantity / orderQty);
        const restantesIndividuales = quantity % orderQty;
        const unidadesEnOrden = ordenesCompletas * orderQty;
        const modOrderPrice = getModifierPriceByTier(mod, product, true);
        const modSinglePrice = getModifierPriceByTier(mod, product, false);
        if (modOrderPrice !== 0 || modSinglePrice !== 0) {
          let parts = [];
          if (unidadesEnOrden > 0 && modOrderPrice !== 0) parts.push(`${unidadesEnOrden} × ${money(modOrderPrice)} (Orden)`);
          if (restantesIndividuales > 0 && modSinglePrice !== 0) parts.push(`${restantesIndividuales} × ${money(modSinglePrice)} (Individual)`);
          if (parts.length) {
            modLines.push(`${mod.label}: ${parts.join(' + ')} = ${money(modOrderPrice * unidadesEnOrden + modSinglePrice * restantesIndividuales)}`);
          }
        }
      } else {
        const modPrice = getModifierPriceByTier(mod, product, false);
        if (modPrice !== 0) {
          modLines.push(`${quantity} × ${money(modPrice)} (Individual) = ${money(modPrice * quantity)}`);
        }
      }
    });
    if (modLines.length) {
      lines.push(`Modificadores: ${modLines.join('; ')}`);
    }
  }
  
  const total = calculateItemTotalWithTierLogic(item, product);
  lines.push(`Total: ${money(total)}`);
  
  return lines.join('\n');
};

// Componente OrderItemCard con acordeón
const OrderItemCard = ({ 
  item, 
  product, 
  index,
  onUpdateQuantity, 
  onUpdateNotes, 
  onEdit, 
  onDelete, 
  isLocked,
  isExpanded,
  onExpand
}) => {
  
  const total = calculateItemTotalWithTierLogic(item, product);
  const pricingTier = item.pricingTier || 'single';
  const quantity = Number(item.quantity) || 1;
  const orderPrice = Number(product.order_price || 0);
  const orderQty = Number(product.order_qty || 0);
  const modifiers = item.selectedModifiers || [];
  
  // Obtener objetos de modificadores completos para mostrar precios
  const modObjects = modifiers.map(label => {
    const mods = product.availableModifiers || product.optionGroups || [];
    const flat = Array.isArray(mods) ? mods : [];
    return flat.find(m => m.label === label);
  }).filter(Boolean);
  
  const statusColors = {
    pendiente: 'badge-warning',
    en_proceso: 'badge-primary',
    finalizado: 'badge-success'
  };
  
  const statusLabels = {
    pendiente: 'Pendiente',
    en_proceso: 'En proceso',
    finalizado: 'Finalizado'
  };
  
  const status = item.status || 'pendiente';
  const statusBadge = statusColors[status] || 'badge-warning';
  const statusLabel = statusLabels[status] || 'Pendiente';
  
  // Miniatura fallback según tipo
  const ThumbnailIcon = product.type === 'bebida' ? Coffee : Utensils;
  
  return (
    <div 
      key={item.id || index}
      style={{ 
        position: 'relative',
        borderRadius: '10px',
        overflow: 'hidden',
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
      }}
    >
      {/* Header siempre visible */}
      <div 
        style={{ 
          display: 'flex', 
          alignItems: 'center', 
          gap: '10px', 
          padding: '10px 12px',
          cursor: 'pointer',
          transition: 'background 0.15s ease',
        }}
        onClick={() => onExpand(index)}
      >
        {/* Miniatura */}
        <div style={{ 
          width: '36px', 
          height: '36px', 
          borderRadius: '6px', 
          overflow: 'hidden',
          flexShrink: 0,
          background: 'rgba(99,102,241,0.15)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          {product.image ? (
            <img 
              src={product.image} 
              alt={product.name} 
              style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
            />
          ) : (
            <ThumbnailIcon size={18} color="var(--text-muted)" />
          )}
        </div>
        
        {/* Nombre + Estatus */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <strong style={{ 
              fontSize: '0.95rem', 
              color: '#fff', 
              whiteSpace: 'nowrap', 
              overflow: 'hidden', 
              textOverflow: 'ellipsis' 
            }}>
              {product.name}
            </strong>
            <span className={`badge ${statusBadge}`} style={{ fontSize: '0.6rem', flexShrink: 0 }}>
              {statusLabel}
            </span>
          </div>
          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            {pricingTier === 'order' 
              ? `Por orden · ${formatQtyUnit(orderQty || 1, product.unit)}`
              : `Individual · ${formatQtyUnit(product.single_qty || 1, product.unit)}`
            }
          </span>
        </div>
        
        {/* Precio total + Cantidad + Flecha */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
          <strong style={{ color: 'var(--success)', fontSize: '1.1rem', whiteSpace: 'nowrap' }}>
            ${total.toFixed(2)}
          </strong>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button 
              className="btn btn-outline" 
              style={{ padding: '2px 6px', height: '24px', opacity: isLocked ? 0.4 : 1 }}
              disabled={isLocked}
              onClick={(e) => { e.stopPropagation(); onUpdateQuantity(item, -1); }}
            >
              <Minus size={10} />
            </button>
            <span style={{ minWidth: '24px', textAlign: 'center', fontWeight: 600, fontSize: '0.9rem', color: '#fff' }}>
              {quantity}
            </span>
            <button 
              className="btn btn-outline" 
              style={{ padding: '2px 6px', height: '24px', opacity: isLocked ? 0.4 : 1 }}
              disabled={isLocked}
              onClick={(e) => { e.stopPropagation(); onUpdateQuantity(item, 1); }}
            >
              <Plus size={10} />
            </button>
          </div>
          <ChevronDown 
            size={16} 
            color="var(--text-muted)" 
            style={{ 
              transition: 'transform 0.2s ease',
              transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
              flexShrink: 0,
            }} 
          />
        </div>
      </div>
      
      {/* Panel expandible */}
      <div style={{ 
        maxHeight: isExpanded ? '500px' : '0', 
        overflow: 'hidden', 
        transition: 'max-height 0.2s ease',
        background: 'rgba(0,0,0,0.15)',
        borderTop: '1px solid var(--border)',
      }}>
        <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          
          {/* Modificadores con precios */}
          {modObjects.length > 0 && (
            <div>
              <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 500, marginBottom: '4px', display: 'block' }}>
                Modificadores seleccionados
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                {modObjects.map((mod, idx) => {
                  let modPrice, tierLabel;
                  
                  if (pricingTier === 'order') {
                    modPrice = getModifierPriceByTier(mod, product, true);
                    tierLabel = 'Orden';
                  } else if (quantity > 1 && orderPrice > 0 && orderQty > 0) {
                    const ordenesCompletas = Math.floor(quantity / orderQty);
                    const restantesIndividuales = quantity % orderQty;
                    const unidadesEnOrden = ordenesCompletas * orderQty;
                    const modOrderPrice = getModifierPriceByTier(mod, product, true);
                    const modSinglePrice = getModifierPriceByTier(mod, product, false);
                    if (unidadesEnOrden > 0 && restantesIndividuales > 0) {
                      modPrice = modOrderPrice * unidadesEnOrden + modSinglePrice * restantesIndividuales;
                      tierLabel = `Orden×${unidadesEnOrden}+Ind×${restantesIndividuales}`;
                    } else if (unidadesEnOrden > 0) {
                      modPrice = modOrderPrice * unidadesEnOrden;
                      tierLabel = `Orden×${unidadesEnOrden}`;
                    } else {
                      modPrice = modSinglePrice * restantesIndividuales;
                      tierLabel = `Ind×${restantesIndividuales}`;
                    }
                  } else {
                    modPrice = getModifierPriceByTier(mod, product, false);
                    tierLabel = 'Individual';
                  }
                  
                  const sign = modPrice >= 0 ? '+' : '−';
                  const abs = Math.abs(modPrice);
                  const isDiscount = modPrice < 0;
                  
                  return (
                    <span 
                      key={idx} 
                      style={{ 
                        background: isDiscount ? 'rgba(239, 68, 68, 0.2)' : 'rgba(139, 92, 246, 0.2)', 
                        color: isDiscount ? '#fca5a5' : '#ddd6fe', 
                        fontSize: '0.68rem', 
                        padding: '3px 8px', 
                        borderRadius: '4px',
                        border: '1px solid ' + (isDiscount ? 'rgba(239, 68, 68, 0.3)' : 'rgba(139, 92, 246, 0.3)'),
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      ✓ {mod.label} {sign}${abs.toFixed(2)} <span style={{fontSize:'0.6rem',opacity:0.7}}>({tierLabel})</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
          
          {/* Desglose de presentación */}
          {quantity > 1 && pricingTier === 'single' && orderPrice > 0 && orderQty > 0 && (
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', padding: '8px', background: 'rgba(255,255,255,0.03)', borderRadius: '6px', lineHeight: 1.6 }}>
              <strong style={{ color: '#cbd5e1', display: 'block', marginBottom: '4px' }}>Desglose de presentación:</strong>
              <span>
                {Math.floor(quantity / orderQty)} Orden{Math.floor(quantity / orderQty) > 1 ? 'es' : ''} de {orderQty} 
                {quantity % orderQty > 0 ? ` + ${quantity % orderQty} Individual` : ''}
              </span>
            </div>
          )}
          
          {/* Notas / Detalles adicionales */}
          <div style={{ marginTop: '4px' }}>
            <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 500, marginBottom: '4px', display: 'block' }}>
              Detalles para {product.type === 'alimento' ? 'Cocina' : 'Barra'}:
            </label>
            <input 
              className="input-base" 
              style={{ padding: '8px 10px', fontSize: '0.8rem', background: 'rgba(0,0,0,0.3)', borderColor: 'rgba(255,255,255,0.1)' }}
              placeholder="Texto libre (ej. sin sal, término medio, servir al final)..."
              value={item.notes || ''}
              disabled={isLocked}
              onChange={(e) => onUpdateNotes(item.id, e.target.value)}
            />
          </div>
          
          {/* Botones Editar y Eliminar */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
            <button 
              type="button"
              className="btn btn-outline"
              style={{ 
                padding: '6px 12px', 
                fontSize: '0.75rem', 
                display: 'flex', 
                alignItems: 'center', 
                gap: '5px',
                opacity: isLocked ? 0.4 : 1
              }}
              onClick={() => onEdit(item)}
              disabled={isLocked}
              title={isLocked ? 'Requiere PIN de Admin para editar' : 'Editar opciones'}
            >
              <Edit3 size={12} />
              <span>Editar</span>
            </button>
            <button 
              className={`btn ${isLocked ? 'btn-danger' : 'btn-outline'}`}
              style={{ 
                padding: '6px 12px', 
                fontSize: '0.75rem', 
                display: 'flex', 
                alignItems: 'center', 
                gap: '5px',
                color: isLocked ? '#fff' : '#f87171',
                borderColor: isLocked ? 'transparent' : 'rgba(239,68,68,0.3)'
              }}
              onClick={() => onDelete(item)}
              title={isLocked ? 'Requiere PIN de Admin para cancelar' : 'Eliminar de orden'}
              disabled={false}
            >
              {isLocked ? <Lock size={12} /> : <Trash2 size={12} />}
              <span>{isLocked ? 'Bloqueado (Admin)' : 'Eliminar'}</span>
            </button>
          </div>
          
        </div>
      </div>
    </div>
  );
};

// Grupos de opciones/modificadores de un producto (preferisce optionGroups no vacío)
const getOptionGroups = (product) => {
  if (!product) return [];
  if (Array.isArray(product.optionGroups) && product.optionGroups.length > 0) return product.optionGroups;
  return normalizeOptionGroups(product.availableModifiers);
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
  const [expandedIndex, setExpandedIndex] = useState(null);
  const initialItemsRef = useRef(orderToEdit ? JSON.parse(JSON.stringify(orderToEdit.items)) : []);
  const [draggedProductId, setDraggedProductId] = useState(null);
  const [dragOverProductId, setDragOverProductId] = useState(null);
  const [dragOverOrder, setDragOverOrder] = useState(false);

  // Cargar datos reales de Supabase (con fallback a IndexedDB offline)
  useEffect(() => {
    async function fetchDatabaseData() {
      try {
        const [cats, prods, staff, tables, clients] = await Promise.all([
          getCategoriesOffline(),
          getProductsOffline(),
          getStaffOffline(),
          getTablesOffline(),
          getClientsOffline()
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
        const results = await getClientsOffline(clientSearch.trim());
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
    const groups = getOptionGroups(product);
    const defaults = groups.flatMap(g => g.choices.filter(c => c.default).map(c => c.label));
    setModalModifiers(defaults);
  };

  // Reconstruir producto desde datos arrastrados (drag-drop) y abrir modal
  const handleOpenAddModalFromDrag = (data) => {
    const catalogProduct = productsList.find(p => String(p.id) === String(data.id));
    const product = catalogProduct || {
      id: data.id,
      name: data.name,
      single_price: data.price,
      order_price: data.orderPrice,
      type: data.type,
      unit: data.unit,
      single_qty: 1,
      order_qty: 1,
    };
    handleOpenAddModal(product);
  };

  // Abrir modal para editar configuración de un ítem ya agregado
  const handleOpenEditItemModal = (item) => {
    if (item.status === 'en_proceso' || item.status === 'finalizado') return;
    setEditingItemId(item.id);
    const catalogProduct = productsList.find(p => String(p.id) === String(item.product.id));
    const base = catalogProduct || {};
    const pickNonEmpty = (a, b) => (Array.isArray(a) && a.length > 0 ? a : (Array.isArray(b) && b.length > 0 ? b : []));
    setModalProduct({
      ...base,
      ...item.product,
      optionGroups: pickNonEmpty(item.product.optionGroups, base.optionGroups),
      availableModifiers: pickNonEmpty(item.product.availableModifiers, base.availableModifiers),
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

  // Calcular precio total en tiempo real en el modal (incluye modificadores y cantidad)
  const modalTotalPrice = modalProduct
    ? calculateItemTotalWithTierLogic({
        quantity: modalQuantity,
        pricingTier: modalPricingTier,
        selectedModifiers: modalModifiers
      }, modalProduct)
    : 0;

  // Obtener precio de modificador individual para mostrar en cada botón
  const getModalModifierPrice = (mod, product) => {
    if (!mod || !product) return 0;
    const isOrderTier = modalPricingTier === 'order';
    const qty = isOrderTier ? (Number(product.order_qty) || 1) : 1;
    return getModifierPriceByTier(mod, product, isOrderTier) * qty;
  };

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
    const groups = getOptionGroups(modalProduct);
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
    const groups = getOptionGroups(modalProduct);
    const selectedOptions = buildStructuredSelection(groups, modalModifiers);
    const basePrice = Number(modalUnitPrice);
    const modifierPrice = modalModifiers.reduce((sum, m) => sum + getModifierPrice(m, modalProduct, basePrice), 0);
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
            modifierPrice,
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
        modifierPrice,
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

  const stationForItem = (it) => {
    const dest = it.destination || (it.product?.type === 'bebida' ? 'bar' : 'kitchen');
    return dest;
  };

  // Calcular qué items cambiaron agrupados por estación (solo para modo edición)
  const getChangedItemsByStation = () => {
    if (!orderToEdit) return { kitchen: [], bar: [] };
    const initial = initialItemsRef.current || [];
    const initialMap = new Map();
    initial.forEach(it => initialMap.set(String(it.id), it));

    const changedByStation = { kitchen: [], bar: [] };

    // Items nuevos o actualizados
    orderItems.forEach(it => {
      const initialIt = initialMap.get(String(it.id));
      if (!initialIt) {
        const station = stationForItem(it);
        changedByStation[station].push({ ...it, type: 'new' });
      } else if (
        it.quantity !== initialIt.quantity ||
        JSON.stringify(it.selectedModifiers) !== JSON.stringify(initialIt.selectedModifiers) ||
        it.notes !== initialIt.notes ||
        it.pricingTier !== initialIt.pricingTier ||
        it.unitPrice !== initialIt.unitPrice ||
        it.modifierPrice !== initialIt.modifierPrice ||
        (it.product?.id || '') !== (initialIt.product?.id || '')
      ) {
        const station = stationForItem(it);
        changedByStation[station].push({ ...it, type: 'updated' });
      }
    });

    // Items eliminados
    initial.forEach(it => {
      const stillExists = orderItems.some(oit => String(oit.id) === String(it.id));
      if (!stillExists) {
        const station = stationForItem(it);
        changedByStation[station].push({ ...it, type: 'cancelled' });
      }
    });

    return changedByStation;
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
    // En modo edición, si no hay cambios no guardar ni mostrar modal de impresión
    if (orderToEdit && !itemsChanged()) {
      await Swal.fire({
        icon: 'info',
        title: 'Sin cambios',
        text: 'No se detectaron cambios en la orden.',
        confirmButtonColor: 'var(--primary)',
        customClass: { popup: 'swal-dark' }
      });
      return;
    }
    try {
      const order = await newOrderForPrint();
      const changedItemsByStation = orderToEdit ? getChangedItemsByStation() : { kitchen: [], bar: [] };
      console.log('[OrderEditor] llamando onSave con:', order, 'changedItemsByStation:', changedItemsByStation);
      onSave(order, changedItemsByStation);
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
      if (a.modifierPrice !== b.modifierPrice) return true;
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

  // Cancelar orden completa (solo en modo edición de orden existente)
  const handleCancelOrder = async () => {
    if (!orderToEdit) return;
    
    const { value: reason } = await Swal.fire({
      title: 'Cancelar orden',
      text: 'Esta acción liberará la mesa y no se puede deshacer.',
      icon: 'warning',
      input: 'textarea',
      inputLabel: 'Motivo de la cancelación *',
      inputPlaceholder: 'Ej. Cliente se retiró, error en la orden...',
      inputAttributes: { required: 'required' },
      showCancelButton: true,
      confirmButtonText: 'Siguiente: PIN Admin',
      cancelButtonText: 'No cancelar',
      confirmButtonColor: 'var(--danger, #ef4444)',
      cancelButtonColor: 'var(--primary)',
      customClass: { popup: 'swal-dark' },
      preConfirm: (value) => {
        if (!value || !value.trim()) {
          Swal.showValidationMessage('El motivo es obligatorio');
          return false;
        }
        return value.trim();
      }
    });

    if (!reason) return;

    const { value: pin } = await Swal.fire({
      title: 'Autorización de administrador',
      text: 'Ingresa el PIN de administrador para confirmar la cancelación.',
      icon: 'question',
      input: 'password',
      inputLabel: 'PIN de administrador *',
      inputPlaceholder: '••••',
      inputAttributes: { required: 'required', autocomplete: 'off' },
      showCancelButton: true,
      confirmButtonText: 'Cancelar orden',
      cancelButtonText: 'Volver',
      confirmButtonColor: 'var(--danger, #ef4444)',
      cancelButtonColor: 'var(--primary)',
      customClass: { popup: 'swal-dark' },
      preConfirm: (value) => {
        const adminPin = import.meta.env.VITE_ADMIN_PIN || '1234';
        if (value !== adminPin && value.toLowerCase() !== 'admin') {
          Swal.showValidationMessage('PIN de administrador incorrecto');
          return false;
        }
        return value;
      }
    });

    if (!pin) return;

    // Procesar cancelación
    try {
      try {
        await cancelOrder(orderToEdit.id, {
          reason,
          by: user?.name || 'Desconocido',
          tableName: orderToEdit.table,
          pin,
        });
      } catch (supabaseErr) {
        await cancelOrderOffline(orderToEdit.id, {
          reason,
          by: user?.name || 'Desconocido',
          tableName: orderToEdit.table,
          pin,
        });
      }
      await Swal.fire({
        icon: 'success',
        title: 'Orden cancelada',
        text: 'La mesa ha sido liberada.',
        confirmButtonColor: 'var(--primary)',
        customClass: { popup: 'swal-dark' }
      });
      onCancel();
    } catch (err) {
      console.error('Error al cancelar orden:', err);
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'No se pudo cancelar la orden: ' + err.message,
        confirmButtonColor: 'var(--primary)',
        customClass: { popup: 'swal-dark' }
      });
    }
  };

  // Cálculos de totales
  const totalAmount = useMemo(() => {
    return orderItems.reduce((acc, curr) => {
      const catalogProduct = productsList.find(p => String(p.id) === String(curr.product.id));
      const product = catalogProduct || curr.product;
      return acc + calculateItemTotalWithTierLogic(curr, product);
    }, 0);
  }, [orderItems, productsList]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)', overflow: 'visible' }}>
      
      {/* 1. BARRA SUPERIOR: ENCABEZADO Y DATOS GENERALES */}
      <div className="card" style={{ padding: '12px 18px', marginBottom: '12px', borderRadius: '12px', flexShrink: 0, position: 'sticky', top: 0, zIndex: 50, background: 'var(--surface)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button className="btn btn-outline" style={{ padding: '6px 10px' }} onClick={handleCancel}>
              <X size={16} /> Cerrar
            </button>
            {orderToEdit && (
              <button className="btn" style={{ padding: '6px 10px', background: 'var(--danger, #ef4444)', color: '#fff', border: 'none' }} onClick={handleCancelOrder}>
                <Trash2 size={16} /> Cancelar Orden
              </button>
            )}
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
              <Save size={16} /> Guardar
            </button>
          </div>
        </div>

        {/* CAMPOS GENERALES: CLIENTE, MESA, MESERO */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr', gap: '14px' }}>
          {/* Autocompletado de Cliente */}
          <div style={{ position: 'relative' }}>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
              CLIENTE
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
              label="MESA"
              value={table}
              groups={tableGroups.length > 0 ? tableGroups : [
                { label: 'Disponibles', options: [
                  { value: 'Mesa 1', label: 'Mesa 1', badge: 'Libre', badgeClass: 'badge-success' },
                  { value: 'Barra 1', label: 'Barra 1', badge: 'Libre', badgeClass: 'badge-success' },
                  { value: 'Para Llevar', label: 'Para Llevar', badge: 'Libre', badgeClass: 'badge-success' },
                ]}
              ]}
              onChange={setTable}
              placeholder="Seleccionar"
            />
          </div>

          {/* Mesero Asignado */}
          <div>
            <Dropdown
              label="MESERO"
              value={waiterId}
              options={waiterOptions}
              onChange={setWaiterId}
              placeholder="Seleccionar mesero"
              emptyText="Sin meseros disponibles"
            />
          </div>
        </div>
      </div>

      {/* 2. CUERPO PRINCIPAL EN 2 COLUMNAS (PRODUCTOS SOLICITADOS 2/3 IZQ  Y  CATÁLOGO / BUSCADOR 1/3 DER) */}
      <div style={{ display: 'grid', gridTemplateColumns: '8fr 4fr', gap: '14px', flex: 1, overflow: 'hidden' }}>

        {/* COLUMNA DERECHA (visual, order: 2): BUSCADOR + MOSAICO DE CATEGORÍAS & PRODUCTOS */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '16px', order: 2 }}>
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
                ← Categorias
              </button>
              <strong style={{ fontSize: '0.95rem', color: 'var(--primary)' }}>{selectedCategory.name}</strong>
            </div>
          )}

          {/* VISTA 1: CARDS DE CATEGORÍAS - Imagen como fondo atenuado, nombre prioritario */}
          {!selectedCategory && !searchProductQuery && (
            <div style={{ flex: 1, overflowY: 'auto' }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '8px' }}>Categorías del Menú:</div>
              <div className="menu-grid">
                {categoriesList.map(cat => {
                  const productCount = productsList.filter(p => p.category === cat.id).length;
                  const bgImage = cat.image_url || cat.image
                    ? `url("${cat.image_url || cat.image}")`
                    : 'none';
                  return (
                    <div
                      key={cat.id}
                      onClick={() => setSelectedCategory(cat)}
                      style={{
                        position: 'relative',
                        minHeight: '150px',
                        borderRadius: '12px',
                        overflow: 'hidden',
                        cursor: 'pointer',
                        background: 'var(--surface)',
                        border: '2px solid var(--border)',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                        transition: 'transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0',
                        backgroundImage: bgImage,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        backgroundRepeat: 'no-repeat',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.02)'; e.currentTarget.style.borderColor = 'var(--primary)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.borderColor = 'var(--border)'; }}
                    >
                      {/* Fondo atenuado sobre la imagen */}
                      <div style={{
                        position: 'absolute',
                        inset: 0,
                        background: 'linear-gradient(to bottom, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0.55) 100%)',
                        pointerEvents: 'none',
                      }} />
                      {/* Contenido sobre el fondo */}
                      <div style={{
                        position: 'relative',
                        zIndex: 2,
                        padding: '16px 12px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        alignItems: 'center',
                        textAlign: 'center',
                        flex: 1,
                        gap: '8px',
                      }}>
                        <span style={{
                          display: 'inline-block',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          color: 'rgba(255,255,255,0.9)',
                          background: 'rgba(0,0,0,0.45)',
                          padding: '2px 10px',
                          borderRadius: '20px',
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px',
                        }}>
                          {productCount} producto{productCount !== 1 ? 's' : ''}
                        </span>
                        <h4 style={{
                          margin: 0,
                          fontSize: '1.25rem',
                          color: '#fff',
                          fontWeight: 800,
                          textShadow: '0 2px 6px rgba(0,0,0,0.6)',
                          lineHeight: '1.2',
                          whiteSpace: 'pre-wrap',
                        }}>
                          {cat.name}
                        </h4>
                      </div>
                    </div>
                  );
                })}
                {categoriesList.length === 0 && (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                    No se encontraron categorías.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VISTA 2: CARDS DE PRODUCTOS - Imagen como fondo atenuado, nombre prioritario, precios visibles */}
          {(selectedCategory || searchProductQuery) && (
            <div style={{ flex: 1, overflowY: 'auto' }}>
              <div className="menu-grid">
                {filteredProducts.map(product => {
                  const bgImage = product.image ? `url("${product.image}")` : 'none';
                  const isInOrder = orderItems.some(oi => oi.productId === product.id || oi.product?.id === product.id);
                  return (
                    <div
                      key={product.id}
                      id={`product-card-${product.id}`}
                      draggable={true}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/json', JSON.stringify({
                          id: product.id,
                          name: product.name,
                          price: product.single_price ?? product.price,
                          orderPrice: product.order_price,
                          type: product.type,
                          unit: product.unit,
                        }));
                        e.dataTransfer.effectAllowed = 'copy';
                        setDraggedProductId(product.id);
                      }}
                      onDragEnd={() => setDraggedProductId(null)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                        setDragOverProductId(product.id);
                      }}
                      onDragLeave={() => setDragOverProductId(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOverProductId(null);
                        // Si se suelta sobre sí mismo, no hacer nada
                        if (product.id === draggedProductId) return;
                      }}
                      style={{
                        position: 'relative',
                        minHeight: '150px',
                        borderRadius: '12px',
                        overflow: 'hidden',
                        cursor: 'pointer',
                        background: 'var(--surface)',
                        border: `2px solid ${dragOverProductId === product.id ? 'var(--primary)' : 'var(--border)'}`,
                        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                        transition: 'transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0',
                        backgroundImage: bgImage,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        backgroundRepeat: 'no-repeat',
                        opacity: draggedProductId === product.id ? 0.5 : 1,
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.02)'; e.currentTarget.style.borderColor = 'var(--primary)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.borderColor = dragOverProductId === product.id ? 'var(--primary)' : 'var(--border)'; }}
                      onClick={() => handleOpenAddModal(product)}
                    >
                      {/* Fondo atenuado sobre la imagen */}
                      <div style={{
                        position: 'absolute',
                        inset: 0,
                        background: isInOrder
                          ? 'linear-gradient(to bottom, rgba(170, 214, 199, 0.25) 0%, rgba(102, 169, 146, 0.45) 100%)'
                          : 'linear-gradient(to bottom, rgba(0,0,0,0.30) 0%, rgba(0,0,0,0.50) 100%)',
                        pointerEvents: 'none',
                      }} />
                      {/* Badge de tipo en esquina superior */}
                      <div style={{
                        position: 'absolute',
                        top: '10px',
                        left: '10px',
                        zIndex: 3,
                        display: 'flex',
                        gap: '6px',
                      }}>
                        {isInOrder && (
                          <span style={{
                            fontSize: '0.65rem',
                            fontWeight: 700,
                            color: '#fff',
                            background: 'rgba(6, 105, 72, 0.9)',
                            padding: '3px 8px',
                            borderRadius: '4px',
                            boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                          }}>
                            ✓ En orden
                          </span>
                        )}
                      </div>
                      {/* Contenido principal sobre el fondo */}
                      <div style={{
                        position: 'relative',
                        zIndex: 2,
                        padding: '16px 12px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        alignItems: 'center',
                        textAlign: 'center',
                        flex: 1,
                        gap: '10px',
                      }}>
                        <h4 style={{
                          margin: 0,
                          fontSize: '1rem',
                          color: '#fff',
                          fontWeight: 800,
                          textShadow: '0 2px 8px rgba(0,0,0,0.7)',
                          lineHeight: '1.2',
                          whiteSpace: 'pre-wrap',
                          letterSpacing: '0.3px',
                        }}>
                          {product.name}
                        </h4>
                        <div style={{
                          display: 'flex',
                          gap: '8px',
                          flexWrap: 'wrap',
                          justifyContent: 'center',
                        }}>
                          <span style={{
                            background: 'rgba(16,185,129,0.9)',
                            color: '#fff',
                            padding: '4px 10px',
                            borderRadius: '6px',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
                          }}>
                            {product.single_qty ?? 1} x ${Math.round(product.single_price ?? product.price)}
                          </span>
                          {product.order_price && (
                            <span style={{
                              background: 'rgba(167,139,250,0.9)',
                              color: '#fff',
                              padding: '4px 10px',
                              borderRadius: '6px',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              whiteSpace: 'nowrap',
                              boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
                            }}>
                              {product.order_qty ?? 1} x ${Math.round(product.order_price)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {filteredProducts.length === 0 && (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                    No se encontraron productos.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* COLUMNA IZQUIERDA (visual, order: 1): CARDS DE PRODUCTOS SOLICITADOS */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '16px', order: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShoppingBag size={18} color="var(--primary)" /> Productos Solicitados ({orderItems.length})
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              * Eliminación libre solo en estatus 'Pendiente'
            </span>
          </div>

          <div 
            onDrop={(e) => {
              e.preventDefault();
              setDragOverOrder(false);
              try {
                const data = JSON.parse(e.dataTransfer.getData('application/json'));
                handleOpenAddModalFromDrag(data);
              } catch (err) {
                console.error('Error procesando producto arrastrado:', err);
              }
            }}
            onDragOver={(e) => e.preventDefault()}
            onDragEnter={() => setDragOverOrder(true)}
            onDragLeave={() => setDragOverOrder(false)}
            style={{ 
              flex: 1, 
              overflowY: 'auto', 
              display: 'flex', 
              flexDirection: 'column', 
              gap: '12px', 
              paddingRight: '4px',
              background: dragOverOrder ? 'rgba(16,185,129,0.08)' : 'transparent',
              borderRadius: dragOverOrder ? '8px' : '0',
              border: dragOverOrder ? '2px dashed var(--success)' : 'none',
              transition: 'background 0.2s, border 0.2s',
            }}
          >
            {orderItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
                <ShoppingBag size={48} style={{ opacity: 0.3, marginBottom: '12px' }} />
                <p style={{ margin: 0, fontWeight: 500 }}>No hay productos en esta orden aún.</p>
                <small>Selecciona cualquier producto del catálogo a la derecha para configurarlo.</small>
              </div>
            ) : (
              orderItems.map((item, index) => {
                const catalogProduct = productsList.find(p => String(p.id) === String(item.product.id));
                const product = catalogProduct || item.product;
                const isLocked = !canEditLocked && (item.status === 'en_proceso' || item.status === 'finalizado');
                return (
                  <OrderItemCard
                    key={item.id}
                    item={item}
                    product={product}
                    index={index}
                    onUpdateQuantity={updateQuantity}
                    onUpdateNotes={updateItemNotes}
                    onEdit={handleOpenEditItemModal}
                    onDelete={handleRequestDelete}
                    isLocked={isLocked}
                    isExpanded={expandedIndex === index}
                    onExpand={(i) => setExpandedIndex(expandedIndex === i ? null : i)}
                  />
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
                <div style={{ textAlign: 'right' }}>
                  <strong style={{ color: 'var(--success)', fontSize: '1.2rem' }}>${modalTotalPrice.toFixed(2)}</strong>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {modalQuantity} × {modalPricingTier === 'order' ? 'Orden' : 'Individual'}
                  </div>
                </div>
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

              {/* Opciones con Checkboxes configurables dinámicamente (solo si hay modificadores definidos) */}
              {getOptionGroups(modalProduct).length > 0 && (
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '8px' }}>
                    Opciones y Modificadores
                  </label>
                  {getOptionGroups(modalProduct).map(group => (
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
                          const modExtraPrice = getModalModifierPrice(choice, modalProduct);
                          const showExtra = modExtraPrice !== 0;
                          return (
                            <div
                              key={choice.id}
                              onClick={() => handleSelectChoice(group, choice)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '8px',
                                padding: '8px 10px',
                                borderRadius: '8px',
                                background: isChecked ? 'rgba(139, 92, 246, 0.15)' : 'rgba(255,255,255,0.03)',
                                border: isChecked ? '1px solid var(--primary)' : '1px solid var(--border)',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0 }}>
                                <input
                                  type={group.type === 'single' ? 'radio' : 'checkbox'}
                                  name={`grp-${group.id}`}
                                  checked={isChecked}
                                  onChange={() => {}}
                                  style={{ cursor: 'pointer', accentColor: 'var(--primary)' }}
                                />
                                <span style={{ fontSize: '0.8rem', color: isChecked ? '#fff' : 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {choice.label}
                                </span>
                              </div>
                              {showExtra && (
                                <span style={{ 
                                  fontSize: '0.7rem', 
                                  color: modExtraPrice > 0 ? '#ffd700' : '#f87171',
                                  fontWeight: 600,
                                  whiteSpace: 'nowrap',
                                  background: modExtraPrice > 0 ? 'rgba(255, 215, 0, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  border: modExtraPrice > 0 ? '1px solid rgba(255, 215, 0, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)'
                                }}>
                                  {modExtraPrice > 0 ? '+' : ''}{modExtraPrice.toFixed(2)}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  {missingRequired.length > 0 && (
                    <p style={{ fontSize: '0.75rem', color: 'var(--danger, #ef4444)', marginTop: '4px' }}>
                      Pendiente: selecciona opción en {missingRequired.join(', ')}.
                    </p>
                  )}
                </div>
              )}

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
