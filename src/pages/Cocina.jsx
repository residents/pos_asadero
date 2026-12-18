import { useState, useEffect, useCallback } from 'react';
import { Bell, Volume2, AlertCircle } from 'lucide-react';
import {
  getOrders,
  updateOrderItemStatus,
  subscribeOrderDetails,
  getConfig,
} from '../services/restaurantService';
import { getOrdersOffline, updateOrderItemStatusOffline } from '../services/offlineService';
import {
  acknowledge as acknowledgeItem,
  registerItem,
  unlockAudio,
  setStationConfig,
  unacknowledge,
  checkExpiration,
} from '../services/stationAlarmStore';
import { useStationAlarm } from '../hooks/useStationAlarm';

const elapsedLabel = (ts) => {
  if (!ts) return '';
  const mins = Math.floor((Date.now() - new Date(ts).getTime()) / 60000);
  if (mins < 1) return 'hace <1 min';
  if (mins < 60) return `hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  return `hace ${hrs} h`;
};

export default function Cocina({ compact = false }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('activas');
  const { pending, config } = useStationAlarm('cocina');

  const load = useCallback(async () => {
    try {
      const data = await getOrdersOffline();
      setOrders(data);
      setError('');
      data.forEach((order) => {
        const inactive = order.status === 'pagado' || order.status === 'cancelado';
        order.items.forEach((item) => {
          const isKitchen = item.destination === 'kitchen' || item.product?.type === 'alimento';
          if (!isKitchen) return;
          if (inactive || item.status === 'finalizado') {
            acknowledgeItem('cocina', item.id);
            return;
          }
          registerItem('cocina', {
            id: item.id,
            orderId: order.id,
            table: order.table,
            name: item.product?.name,
            createdAt: item.itemCreatedAt,
            updatedAt: item.itemCreatedAt,
            status: item.status,
          });
        });
      });
    } catch (err) {
      console.error(err);
      setError('No se pudieron cargar las órdenes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const unsub = subscribeOrderDetails(() => load());
    return () => { try { unsub?.(); } catch { /* ignore */ } };
  }, [load]);

  useEffect(() => {
    (async () => {
      try {
        const cfg = await getConfig();
        setStationConfig('cocina', {
          enabled: cfg.audio_enabled !== false,
          volume: Number(cfg.audio_volume || 1),
          tone: cfg.audio_tone || 'beep',
          pendingMinutes: Number(cfg.kitchen_pending_minutes || 10),
          processingMinutes: Number(cfg.kitchen_processing_minutes || 10),
        });
      } catch {
        /* config no disponible aún, usa defaults */
      }
    })();
  }, []);

  useEffect(() => {
    const t = setInterval(() => checkExpiration('cocina'), 30000);
    return () => clearInterval(t);
  }, []);

  const allItems = [];
  const counts = { pendiente: 0, en_proceso: 0, finalizado: 0 };
  orders.forEach((order) => {
    if (order.status === 'pagado' || order.status === 'cancelado') return;
    order.items.forEach((item) => {
      const isKitchen = item.destination === 'kitchen' || item.product?.type === 'alimento';
      if (!isKitchen) return;
      if (counts[item.status] !== undefined) counts[item.status]++;
      allItems.push({
        ...item,
        table: order.table,
        client: order.client,
        orderId: order.id,
        waiterName: order.waiterName,
      });
    });
  });

  const foodItems = allItems
    .filter((item) => {
      if (statusFilter === 'activas') return item.status === 'pendiente' || item.status === 'en_proceso';
      return item.status === 'finalizado';
    })
    .sort((a, b) => {
      if (statusFilter === 'finalizado') {
        return new Date(b.itemCreatedAt || 0) - new Date(a.itemCreatedAt || 0) || (b.id - a.id);
      }
      const rankA = a.status === 'pendiente' ? 0 : 1;
      const rankB = b.status === 'pendiente' ? 0 : 1;
      if (rankA !== rankB) return rankA - rankB;
      return new Date(a.itemCreatedAt || 0) - new Date(b.itemCreatedAt || 0) || (a.id - b.id);
    });

  const changeStatus = async (orderId, itemId, newStatus) => {
    try {
      acknowledgeItem('cocina', itemId);
      await updateOrderItemStatusOffline(orderId, itemId, newStatus);
      await load();
    } catch (err) {
      console.error(err);
      setError('No se pudo actualizar el estado.');
    }
  };

  const isExpired = (item) => {
    const now = Date.now();
    const pendingMin = Number(config.pendingMinutes || 10) * 60000;
    const processingMin = Number(config.processingMinutes || 10) * 60000;
    const created = new Date(item.itemCreatedAt || 0).getTime();
    if (item.status === 'pendiente' && now - created > pendingMin) return true;
    if (item.status === 'en_proceso' && now - created > processingMin) return true;
    return false;
  };

  return (
    <div style={{ maxWidth: compact ? '100%' : '900px', margin: '0 auto' }}>
      {!compact && <h1>Módulo Cocina</h1>}
      {!compact && (
        <p style={{ color: 'var(--text-muted)', marginBottom: '12px' }}>
          Alimentos en preparación · orden de llegada
        </p>
      )}

      <div className="card" role="tablist" style={{ display: 'flex', gap: '8px', padding: '8px 12px', marginBottom: '14px', position: 'sticky', top: 0, zIndex: 20, background: 'var(--surface)', flexWrap: 'wrap' }}>
        {[
          { key: 'activas', label: 'Activas', color: 'var(--warning)' },
          { key: 'finalizado', label: 'Listos', color: 'var(--success)' },
        ].map((t) => {
          const count = t.key === 'activas' ? counts.pendiente + counts.en_proceso : counts.finalizado;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={statusFilter === t.key}
              className={`btn ${statusFilter === t.key ? 'btn-primary' : 'btn-outline'}`}
              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
              onClick={() => setStatusFilter(t.key)}
            >
              <strong style={{ color: statusFilter === t.key ? '#fff' : t.color }}>{count}</strong> {t.label}
            </button>
          );
        })}
      </div>

      {pending.length > 0 && (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 14px', marginBottom: '14px', background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.35)' }}>
          <Bell size={16} color="var(--warning)" />
          <strong style={{ color: 'var(--warning)', fontSize: '0.85rem' }}>{pending.length} pendiente(s) de lectura</strong>
          <button className="btn btn-outline" style={{ marginLeft: 'auto', padding: '3px 10px', fontSize: '0.72rem' }} onClick={unlockAudio}>
            <Volume2 size={14} /> Activar sonido
          </button>
        </div>
      )}

      {error && (
        <div className="card" style={{ padding: '10px 14px', marginBottom: '14px', color: 'var(--danger, #ef4444)', fontSize: '0.85rem' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '40px' }}>Cargando órdenes...</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {foodItems.map((item, idx) => {
            const isNext = statusFilter === 'activas' && idx === 0;
            const isPending = item.status === 'pendiente';
            const needsAck = item.status !== 'finalizado' && pending.some((p) => p.id === item.id);
            const expired = isExpired(item);
            return (
              <div
                key={item.id}
                className={`card${needsAck ? ' alarm-pulse' : ''}${expired ? ' alarm-expired' : ''}`}
                style={{
                  display: 'flex',
                  alignItems: 'stretch',
                  gap: '12px',
                  padding: '12px 14px',
                  borderLeft: `4px solid ${expired ? 'var(--danger)' : needsAck || isPending ? 'var(--warning)' : 'var(--primary)'}`,
                  outline: isNext ? '2px solid var(--warning)' : 'none',
                  cursor: needsAck ? 'pointer' : 'default',
                }}
                onClick={() => { acknowledgeItem('cocina', item.id); }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: '64px' }}>
                  <span style={{ fontSize: '1.4rem', fontWeight: 800, lineHeight: 1 }}>#{idx + 1}</span>
                  {isNext && (
                    <span className="badge badge-warning" style={{ marginTop: '6px', fontSize: '0.6rem' }}>PRÓXIMO</span>
                  )}
                  {expired && (
                    <span className="badge badge-danger" style={{ marginTop: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '20px', height: '20px' }}>
                      <AlertCircle size={10} color="#fff" />
                    </span>
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'baseline' }}>
                    <strong style={{ fontSize: '1.05rem' }}>{item.table}</strong>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{elapsedLabel(item.itemCreatedAt)}</span>
                  </div>
                  <div style={{ fontSize: '0.95rem', margin: '2px 0' }}>
                    <strong>{item.quantity || 1}x</strong> {item.product.name}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Mesero: {item.waiterName || 'Staff'} {item.client ? `· Cliente: ${item.client}` : ''}
                  </div>

                  {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                      {item.selectedModifiers.map((mod, i) => (
                        <span key={i} style={{ background: 'rgba(139,92,246,0.2)', color: '#ddd6fe', fontSize: '0.7rem', padding: '2px 8px', borderRadius: '4px' }}>✓ {mod}</span>
                      ))}
                    </div>
                  )}

                  {item.notes && (
                    <div style={{ background: 'rgba(245,158,11,0.15)', borderLeft: '3px solid #f59e0b', padding: '5px 9px', borderRadius: '4px', fontSize: '0.78rem', color: '#fbbf24', marginTop: '6px' }}>
                      <strong>Detalles:</strong> {item.notes}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '6px' }}>
                  {isPending && (
                    <button className="btn btn-outline" style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }} onClick={(e) => { e.stopPropagation(); changeStatus(item.orderId, item.id, 'en_proceso'); }}>
                      Preparar
                    </button>
                  )}
                  {item.status === 'en_proceso' && (
                    <button className="btn btn-success" onClick={(e) => { e.stopPropagation(); changeStatus(item.orderId, item.id, 'finalizado'); }}>
                      Listo
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {foodItems.length === 0 && (
            <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '40px' }}>
              {statusFilter === 'activas' && 'No hay alimentos activos.'}
              {statusFilter === 'finalizado' && 'No hay alimentos listos.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}