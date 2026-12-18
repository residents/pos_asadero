import { useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { cancelOrder } from '../services/restaurantService';
import { cancelOrderOffline } from '../services/offlineService';
import { useAuth } from '../context/AuthContext';

export default function CancelOrderModal({ order, onClose, onCancelled }) {
  const { user } = useAuth();
  const [pin, setPin] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const adminPin = import.meta.env.VITE_ADMIN_PIN || '1234';

  const handleCancel = async () => {
    setError('');
    if (pin !== adminPin) {
      setError('PIN de administrador incorrecto.');
      return;
    }
    if (!reason.trim()) {
      setError('Captura el motivo de la cancelación.');
      return;
    }
    setSaving(true);
    try {
      // Intentar cancelar en Supabase primero
      try {
        await cancelOrder(order.id, {
          reason: reason.trim(),
          by: user?.name || 'Desconocido',
          tableName: order.table,
          pin,
        });
      } catch (supabaseErr) {
        // Si falla (sin internet), usar modo offline
        await cancelOrderOffline(order.id, {
          reason: reason.trim(),
          by: user?.name || 'Desconocido',
          tableName: order.table,
          pin,
        });
      }
      onCancelled();
    } catch (err) {
      console.error(err);
      setError(err.message || 'No se pudo cancelar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 140, padding: '20px' }}>
      <div className="card" style={{ width: '100%', maxWidth: '420px', background: 'var(--surface)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0 }}>Cancelar Orden · {order.table}</h3>
          <button className="btn btn-outline" style={{ padding: '4px 8px' }} onClick={onClose} disabled={saving}><X size={16} /></button>
        </div>

        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 12px' }}>
          Esta acción requiere autorización de administrador y liberará la mesa.
        </p>

        <div style={{ marginBottom: '12px' }}>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>PIN de administrador *</label>
          <input className="input-base" type="password" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="••••" disabled={saving} />
        </div>

        <div style={{ marginBottom: '12px' }}>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Motivo *</label>
           <textarea className="input-base" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej. Cliente se retiró, error en la orden..." disabled={saving} />
        </div>

        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0 0 12px' }}>
          Autoriza: <strong>{user?.name || 'Desconocido'}</strong>
        </p>

        {error && (
          <p style={{ fontSize: '0.8rem', color: 'var(--danger, #ef4444)', display: 'flex', alignItems: 'center', gap: '6px', margin: '0 0 8px' }}>
            <AlertTriangle size={14} /> {error}
          </p>
        )}

        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={onClose} disabled={saving}>Volver</button>
          <button className="btn btn-danger" style={{ flex: 1.5 }} onClick={handleCancel} disabled={saving}>
             {saving ? 'Cancelando...' : 'Cancelar orden'}
          </button>
        </div>
      </div>
    </div>
  );
}