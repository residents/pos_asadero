import { useState, useMemo, useEffect } from 'react';
import { X, Calendar, User, StickyNote, History, ChevronLeft } from 'lucide-react';

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const relativeDate = (iso) => {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
  if (diff <= 0) return 'Hoy';
  if (diff === 1) return 'Ayer';
  if (diff === 2) return 'Hace 2 días';
  return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
};

const matchesFilter = (iso, filter) => {
  const d = new Date(iso);
  const now = new Date();
  if (filter === 'today') return startOfDay(d).getTime() === startOfDay(now).getTime();
  if (filter === 'yesterday') {
    const y = new Date(now); y.setDate(now.getDate() - 1);
    return startOfDay(d).getTime() === startOfDay(y).getTime();
  }
  if (filter === 'week') {
    const weekAgo = new Date(now); weekAgo.setDate(now.getDate() - 6);
    return startOfDay(d) >= startOfDay(weekAgo);
  }
  if (filter === 'month') {
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }
  return true;
};

const FILTERS = [
  { key: 'today', label: 'Hoy' },
  { key: 'yesterday', label: 'Ayer' },
  { key: 'week', label: 'Esta semana' },
  { key: 'month', label: 'Este mes' },
  { key: 'all', label: 'Todas' },
];

export default function OrderHistory({ orders = [], isOpen = false, onClose }) {
  const [filter, setFilter] = useState('today');
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setSelected(null);
    }
  }, [isOpen]);

  const filtered = useMemo(
    () => orders.filter(o => matchesFilter(o.createdAt, filter)),
    [orders, filter]
  );

  if (!isOpen) return null;

  return (
    <>
      <div
        className="order-history-backdrop"
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.4)',
          backdropFilter: 'blur(2px)',
          zIndex: 90,
          animation: 'fadeIn 0.2s ease'
        }}
      />
      <aside
        className="order-history-sidebar"
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          width: '380px',
          maxWidth: '100vw',
          background: 'var(--surface)',
          borderLeft: '1px solid var(--border)',
          zIndex: 100,
          display: 'flex',
          flexDirection: 'column',
          animation: 'slideInRight 0.3s ease',
          boxShadow: '-4px 0 20px rgba(0,0,0,0.3)'
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '14px 16px',
          borderBottom: '1px solid var(--border)',
          position: 'sticky',
          top: 0,
          background: 'var(--surface)',
          zIndex: 10
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <History size={20} color="var(--primary)" />
            <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Historial de Órdenes</h3>
          </div>
          <button
            className="btn btn-outline"
            style={{ padding: '6px 8px' }}
            onClick={onClose}
            aria-label="Cerrar historial"
          >
            <X size={18} />
          </button>
        </div>

        {/* Filtros */}
        <div style={{
          display: 'flex',
          gap: '6px',
          flexWrap: 'wrap',
          padding: '12px 16px',
          borderBottom: '1px solid var(--border)',
          position: 'sticky',
          top: 52,
          background: 'var(--surface)',
          zIndex: 9
        }}>
          {FILTERS.map(f => (
            <button
              key={f.key}
              className={`btn ${filter === f.key ? 'btn-primary' : 'btn-outline'}`}
              style={{ padding: '6px 12px', fontSize: '0.75rem', whiteSpace: 'nowrap' }}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Lista */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '12px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px'
        }}>
          {filtered.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: '40px 10px',
              color: 'var(--text-muted)',
              fontSize: '0.85rem'
            }}>
              Sin órdenes en este período.
            </div>
          ) : filtered.map(o => (
            <div
              key={o.id}
              onClick={() => setSelected(o)}
              style={{
                border: '1px solid var(--border)',
                borderRadius: '10px',
                padding: '10px 12px',
                cursor: 'pointer',
                background: 'rgba(255,255,255,0.03)',
                transition: 'background 0.15s, border-color 0.15s'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.06)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
            >
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '4px'
              }}>
                <span style={{ fontSize: '0.7rem', color: 'var(--primary)', fontWeight: 600 }}>
                  {relativeDate(o.createdAt)}
                </span>
                <span className={`badge ${
                  o.status === 'finalizado' ? 'badge-success' :
                  o.status === 'en_proceso' ? 'badge-primary' : 'badge-warning'
                }`} style={{ fontSize: '0.6rem' }}>
                  {(o.status || 'pendiente').replace('_', ' ')}
                </span>
              </div>
              <div style={{ fontSize: '0.85rem' }}><strong>{o.client}</strong></div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Mesero: {o.waiterName}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', fontSize: '0.78rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>{o.items.length} productos</span>
                <span style={{ color: 'var(--success)', fontWeight: 600 }}>${o.total}</span>
              </div>
              {o.tip > 0 && (
                <div style={{ fontSize: '0.72rem', color: 'var(--success)' }}>Propina: ${o.tip}</div>
              )}
            </div>
          ))}
        </div>
      </aside>

      {/* Modal detalle orden seleccionada */}
      {selected && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 120,
            padding: '20px'
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setSelected(null); }}
        >
          <div className="card" style={{
            width: '100%',
            maxWidth: '480px',
            background: 'var(--surface)',
            maxHeight: '90vh',
            overflowY: 'auto',
            animation: 'scaleIn 0.2s ease'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '14px',
              position: 'sticky',
              top: 0,
              background: 'var(--surface)',
              paddingBottom: '10px',
              borderBottom: '1px solid var(--border)',
              zIndex: 5
            }}>
              <h3 style={{ margin: 0 }}>Orden #{selected.orderNumber || selected.id}</h3>
              <button className="btn btn-outline" style={{ padding: '4px 8px' }} onClick={() => setSelected(null)}>
                <X size={16} />
              </button>
            </div>

            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
              marginBottom: '14px',
              fontSize: '0.85rem'
            }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Calendar size={14} />
                {new Date(selected.createdAt).toLocaleString('es-MX')}
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <User size={14} />
                {selected.client}
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <StickyNote size={14} />
                Mesa: {selected.table}
              </span>
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 12px' }}>
              Mesero: {selected.waiterName}
            </p>

            <div style={{ borderTop: '1px solid var(--border)' }}>
              {selected.items.map(it => (
                <div
                  key={it.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '8px 0',
                    borderBottom: '1px solid var(--border)',
                    fontSize: '0.85rem'
                  }}
                >
                  <span><strong>{it.quantity}x</strong> {it.product?.name}</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    ${(Number(it.product?.price) * it.quantity).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              marginTop: '14px',
              fontSize: '0.9rem',
              paddingTop: '10px',
              borderTop: '1px solid var(--border)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Total</span>
                <strong style={{ color: 'var(--success)' }}>${selected.total}</strong>
              </div>
              {selected.tip > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Propina</span>
                  <span style={{ color: 'var(--success)' }}>${selected.tip}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}