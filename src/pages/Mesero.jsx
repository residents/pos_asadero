import { useState, useEffect, useMemo } from 'react';
import { getOrders, saveOrder, setTableStatus, getOrder, cancelOrder, getNextOrderNumber } from '../services/restaurantService';
import { getOrdersOffline, saveOrderOffline, setTableStatusOffline } from '../services/offlineService';
import { queueOrder, queueOrderItem, queueDelete } from '../db/syncQueue';
import OrderEditor from '../components/OrderEditor';
import OrderHistory from '../components/OrderHistory';
import TicketModal from '../components/TicketModal';
import CancelOrderModal from '../components/CancelOrderModal';
import QuickChargeModal from '../components/QuickChargeModal';
import OrderConfirmationModal from '../components/OrderConfirmationModal';
import PrintOptionsModal from '../components/PrintOptionsModal';
import { Plus, User, Clock, Utensils, CheckCircle, CreditCard, History, Printer, Trash2, Pencil, DollarSign } from 'lucide-react';

function OrderCard({ order, onEdit, onCancel, onCharge, onPrint, hasPreparation }) {
  const totalOrder = order.items.reduce((sum, item) => sum + (item.product.price * (item.quantity || 1)), 0);

  return (
    <div className="card" style={{ 
      display: 'flex', 
      flexDirection: 'column',
      border: '1px solid var(--border)',
      borderRadius: '10px',
      overflow: 'hidden',
      background: 'var(--surface)'
    }}>
      {/* Fila superior: nombre cliente, status, total, acciones */}
      <div 
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          padding: '12px 16px',
          background: 'rgba(255,255,255,0.02)',
          borderBottom: '1px solid var(--border)'
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1, minWidth: 0 }}>
          <div style={{ 
            fontSize: '1.1rem', 
            fontWeight: 700, 
            color: 'var(--primary)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}>
            {order.client || 'Anónimo'}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            <span className={`badge ${order.status === 'finalizado' ? 'badge-success' : order.status === 'en_proceso' ? 'badge-primary' : 'badge-warning'}`} style={{ fontSize: '0.7rem', padding: '2px 8px' }}>
              {(order.status || 'pendiente').replace('_', ' ')}
            </span>
            <span style={{ whiteSpace: 'nowrap' }}>
              mesero: {order.waiterName || 'Staff'}
            </span>
          </div>
        </div>
        <div style={{ 
          fontSize: '1.1rem', 
          fontWeight: 700, 
          color: 'var(--success)',
          whiteSpace: 'nowrap',
          marginRight: '12px',
          minWidth: '70px',
          textAlign: 'right'
        }}>
          ${totalOrder.toFixed(2)}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <button 
            className="btn btn-outline" 
            style={{ padding: '6px 10px', fontSize: '0.7rem', whiteSpace: 'nowrap' }} 
            onClick={(e) => { e.stopPropagation(); onCharge(order); }}
            title="Cobrar"
          >
            <DollarSign size={14} />
          </button>
          <button 
            className="btn btn-outline" 
            style={{ padding: '6px 10px', fontSize: '0.7rem', whiteSpace: 'nowrap' }} 
            onClick={(e) => { e.stopPropagation(); onEdit(order); }}
            title="Editar"
          >
            <Pencil size={14} />
          </button>
          <button 
            className="btn btn-outline" 
            style={{ padding: '6px 10px', fontSize: '0.7rem', whiteSpace: 'nowrap' }} 
            onClick={(e) => { e.stopPropagation(); onPrint(order); }}
            title="Imprimir"
          >
            <Printer size={14} />
          </button>
        </div>
      </div>

      {/* Botones de acciones y lista de items - siempre visible */}
      <div style={{ padding: '12px 16px 16px' }}>
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          marginBottom: '12px',
          gap: '12px',
          flexWrap: 'wrap'
        }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            {order.items.length} producto{order.items.length !== 1 ? 's' : ''}
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button 
              className="btn btn-danger" 
              style={{ padding: '6px 10px', fontSize: '0.75rem', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '6px' }} 
              onClick={(e) => { e.stopPropagation(); onCancel(order); }} 
              disabled={hasPreparation} 
              title={hasPreparation ? 'No se puede cancelar una orden en preparación o finalizada' : 'Cancelar orden'}
            >
              <Trash2 size={14} /> Cancelar
            </button>
          </div>
        </div>

        {/* Lista de items */}
        <div style={{ marginTop: '12px' }}>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {order.items.map(item => (
              <li 
                key={item.id} 
                style={{ 
                  display: 'flex', 
                  flexDirection: 'column',
                  gap: '2px',
                  padding: '8px 12px',
                  background: 'rgba(255,255,255,0.02)',
                  borderRadius: '6px',
                  border: '1px solid var(--border)',
                  fontSize: '0.85rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <span style={{ fontWeight: 600, flex: 1 }}>
                    <strong>{item.quantity || 1}x</strong> {item.product.name}
                  </span>
                  <span style={{ 
                    fontSize: '0.8rem', 
                    color: 'var(--text-muted)',
                    whiteSpace: 'nowrap',
                    marginLeft: '12px'
                  }}>
                    ${(item.product.price * (item.quantity || 1)).toFixed(2)}
                  </span>
                </div>
                {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                  <div style={{ 
                    fontSize: '0.75rem', 
                    color: 'var(--primary)',
                    paddingLeft: '16px',
                    borderLeft: '2px solid var(--primary)',
                    marginTop: '2px'
                  }}>
                    + {item.selectedModifiers.join(', ')}
                  </div>
                )}
                {item.notes && (
                  <div style={{ 
                    fontSize: '0.75rem', 
                    color: '#f59e0b',
                    fontStyle: 'italic',
                    paddingLeft: '16px',
                    borderLeft: '2px solid #f59e0b',
                    marginTop: '2px'
                  }}>
                    Detalle: {item.notes}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export default function Mesero() {
  const [orders, setOrders] = useState([]);
  const [editingOrder, setEditingOrder] = useState(null);
  const [isCreating, setIsCreating] = useState(false);
  const [history, setHistory] = useState([]);
  const [chargingOrder, setChargingOrder] = useState(null);
  const [cancellingOrder, setCancellingOrder] = useState(null);
  const [confirmingOrder, setConfirmingOrder] = useState(null);
  const [changedItemsByStation, setChangedItemsByStation] = useState({ kitchen: [], bar: [] });
  const [showQuickCharge, setShowQuickCharge] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  const loadOrders = async () => {
    try {
      const data = await getOrdersOffline();
      setOrders(data);
      setHistory(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => { loadOrders(); }, []);

  const activeOrders = orders.filter(o => o.status !== 'pagado' && o.status !== 'cancelado');

  const filteredOrders = useMemo(() => {
    if (!searchQuery.trim()) return activeOrders;
    const q = searchQuery.toLowerCase();
    return activeOrders.filter(order =>
      (order.client || '').toLowerCase().includes(q) ||
      (order.table || '').toLowerCase().includes(q) ||
      (order.waiterName || '').toLowerCase().includes(q)
    );
  }, [activeOrders, searchQuery]);

  const hasPreparation = (order) =>
    (order.items || []).some(i => i.status === 'en_proceso' || i.status === 'finalizado');

  const getStatusBadge = (status) => {
    switch(status) {
       case 'pendiente': return <span className="badge badge-warning">Pendiente</span>;
       case 'en_proceso': return <span className="badge badge-primary" style={{ background: 'rgba(139, 92, 246, 0.2)', color: 'var(--primary)'}}>En Proceso</span>;
       case 'finalizado': return <span className="badge badge-success">Finalizado</span>;
       default: return null;
    }
  };

  const handleSaveOrder = async (savedOrder, changedItemsByStationParam) => {
    console.log('[Mesero] handleSaveOrder called with:', savedOrder, 'changedItemsByStation:', changedItemsByStationParam);
    setChangedItemsByStation(changedItemsByStationParam || { kitchen: [], bar: [] });
    setConfirmingOrder(savedOrder);
  };

  const handleConfirmed = async () => {
    console.log('[Mesero] handleConfirmed called, confirmingOrder:', confirmingOrder);
    if (!confirmingOrder) return;
    try {
      const saved = await saveOrderOffline(confirmingOrder);
      // Encolar orden y detalles para sincronización
      await queueOrder(saved);
      for (const item of confirmingOrder.items || []) {
        await queueOrderItem({
          ...item,
          order_id: saved.id,
        });
      }
      await setTableStatusOffline(confirmingOrder.table, 'occupied');
    } catch (err) {
      console.error('Error al guardar orden:', err);
      alert('No se pudo guardar la orden.');
    }
    setConfirmingOrder(null);
    setEditingOrder(null);
    setIsCreating(false);
    await loadOrders();
  };

  const handleEdit = (order) => {
    if (order.status === 'pagado' || order.status === 'cancelado') return;
    setEditingOrder(order);
  };

  const handleCharge = (order) => {
    setChargingOrder(order);
  };

  const [printOrder, setPrintOrder] = useState(null);

  const handlePrint = (order) => {
    setPrintOrder(order);
  };

  // Si está creando o editando, mostramos la pantalla de diseño de orden completa
  if (isCreating || editingOrder) {
    return (
      <div style={{ zoom: 1.25 }}>
        <OrderEditor
          orderToEdit={editingOrder}
          activeOrders={orders}
          onSave={handleSaveOrder}
          onCancel={() => {
            setIsCreating(false);
            setEditingOrder(null);
            setConfirmingOrder(null);
          }}
        />
        {confirmingOrder && (
          <OrderConfirmationModal
            order={confirmingOrder}
            changedItemsByStation={changedItemsByStation}
            onClose={() => { setConfirmingOrder(null); setChangedItemsByStation({ kitchen: [], bar: [] }); }}
            onConfirmed={handleConfirmed}
          />
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', zoom: 1.25 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h1>Módulo Meseros</h1>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Buscar por cliente, mesa o mesero..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input-base"
              style={{ width: '280px', padding: '8px 12px', fontSize: '0.9rem' }}
              autoComplete="off"
            />
            <button className="btn btn-outline" onClick={() => setShowHistory(true)} style={{ padding: '8px 12px' }} title="Ver historial">
              <History size={18} />
            </button>
            <button className="btn btn-success" onClick={() => setShowQuickCharge(true)}>
              <CreditCard size={18} /> Cobro rápido
            </button>
            <button className="btn btn-primary" onClick={() => setIsCreating(true)}>
              <Plus size={18} /> Nueva Orden
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {filteredOrders.map(order => (
          <OrderCard
            key={order.id}
            order={order}
            onEdit={handleEdit}
            onCancel={setCancellingOrder}
            onCharge={handleCharge}
            onPrint={handlePrint}
            hasPreparation={hasPreparation(order)}
          />
        ))}
        </div>
      </div>

      <OrderHistory
        orders={history}
        isOpen={showHistory}
        onClose={() => setShowHistory(false)}
      />

      {chargingOrder && (
        <TicketModal
          order={chargingOrder}
          onClose={() => setChargingOrder(null)}
          onPaid={() => { setChargingOrder(null); loadOrders(); }}
        />
      )}

      {cancellingOrder && (
        <CancelOrderModal
          order={cancellingOrder}
          onClose={() => setCancellingOrder(null)}
          onCancelled={() => { setCancellingOrder(null); loadOrders(); }}
        />
      )}

      {showQuickCharge && (
        <QuickChargeModal onClose={() => setShowQuickCharge(false)} />
      )}

      {printOrder && (
        <PrintOptionsModal
          order={printOrder}
          onClose={() => setPrintOrder(null)}
        />
      )}
    </div>
  );
}