import { useState, useEffect } from 'react';
import { X, CreditCard, AlertTriangle } from 'lucide-react';
import { clipCharge, pollClipStatus, getClipDevices, getClipLatest } from '../services/restaurantService';

const money = (n) => `$${Number(n || 0).toFixed(2)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const normalizeDevices = (data) => {
  const arr = Array.isArray(data) ? data : (data?.devices || data?.data || data?.results || []);
  return arr
    .map((d) => ({
      serial: d.serial_number_pos || d.serial || d.serialNumber || d.serial_number || d.id || '',
      status: String(d.status || d.state || (d.is_online ? 'online' : d.is_online === false ? 'offline' : '') || '').toLowerCase(),
      name: d.name || d.alias || d.label || '',
    }))
    .filter((d) => d.serial);
};

export default function QuickChargeModal({ onClose }) {
  const [amount, setAmount] = useState('');
  const [devices, setDevices] = useState([]);
  const [selectedSerial, setSelectedSerial] = useState('');
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [deviceError, setDeviceError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState('');
  const [clipMsg, setClipMsg] = useState('');

  const loadDevices = async () => {
    setLoadingDevices(true);
    setDeviceError('');
    try {
      const data = await getClipDevices();
      const list = normalizeDevices(data);
      setDevices(list);
      if (list.length && !selectedSerial) {
        const online = list.find((d) => d.status === 'online' || d.status === 'connected' || d.status === 'ready');
        setSelectedSerial((online || list[0]).serial);
      }
    } catch (err) {
      setDeviceError(err.message || 'No se pudieron consultar los dispositivos Clip.');
    } finally {
      setLoadingDevices(false);
    }
  };

  useEffect(() => { loadDevices(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const total = Number(amount) || 0;

  const handleCharge = async () => {
    setError('');
    setClipMsg('');
    if (total <= 0) {
      setError('Ingresa un monto válido.');
      return;
    }
    setProcessing(true);
    try {
      const serial = (selectedSerial || '').trim();
      setClipMsg('Enviando solicitud a la terminal Clip...');
      const intent = await clipCharge(total, `QC-${Date.now()}`, serial || undefined, null);
      let pinpadRequestId = intent?.pinpadRequestId || intent?.id || null;

      if (!pinpadRequestId && serial) {
        setClipMsg('Consultando el folio en la terminal...');
        for (let i = 0; i < 3 && !pinpadRequestId; i++) {
          await sleep(2000);
          const latest = await getClipLatest(serial);
          pinpadRequestId = latest?.pinpadRequestId || latest?.id || null;
        }
      }

      if (!pinpadRequestId) {
        throw new Error('La terminal no devolvió el folio de la solicitud.');
      }

      setClipMsg('Esperando el pago en la terminal...');
      const result = await pollClipStatus(pinpadRequestId, { intervalMs: 2000, timeoutMs: 180000 });
      const status = String(result?.status || '').toUpperCase();
      if (status === 'APPROVED') {
        setPaid(true);
        setClipMsg('');
      } else if (status === 'REJECTED') {
        throw new Error('Pago rechazado en la terminal.');
      } else if (status === 'CANCELED') {
        throw new Error('Pago cancelado en la terminal.');
      } else {
        throw new Error('Tiempo agotado esperando el pago.');
      }
    } catch (err) {
      setError(err.message || 'No se pudo cobrar.');
    } finally {
      setProcessing(false);
      setClipMsg('');
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '20px' }}>
      <div className="card" style={{ width: '100%', maxWidth: '420px', background: 'var(--surface)', padding: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}><CreditCard size={18} /> Cobro rápido</h3>
          <button className="btn btn-outline" style={{ padding: '4px 8px' }} onClick={onClose} disabled={processing}><X size={16} /></button>
        </div>

        {paid ? (
          <>
            <div style={{ padding: '12px', borderRadius: '8px', background: 'rgba(34,197,94,0.15)', color: 'var(--success)', fontWeight: 700, textAlign: 'center', marginBottom: '12px' }}>
              Pago exitoso · {money(total)}
            </div>
            <button className="btn btn-primary" style={{ width: '100%' }} onClick={onClose}>Cerrar</button>
          </>
        ) : (
          <>
            <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Monto fijo</label>
            <input
              className="input-base"
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              disabled={processing}
            />
            <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
              {[50, 100, 200, 500].map((v) => (
                <button
                  key={v}
                  type="button"
                  className={`btn ${total === v ? 'btn-primary' : 'btn-outline'}`}
                  style={{ padding: '2px 10px', fontSize: '0.75rem' }}
                  onClick={() => setAmount(v)}
                  disabled={processing}
                >
                  {money(v)}
                </button>
              ))}
            </div>

            <div style={{ marginTop: '12px' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Terminal: {loadingDevices ? 'buscando...' : (devices.find((d) => d.serial === selectedSerial)?.name || selectedSerial || 'configurada por defecto')}
              </span>
              {deviceError && <p style={{ fontSize: '0.72rem', color: 'var(--danger, #ef4444)', margin: '4px 0 0' }}>{deviceError}</p>}
            </div>

            {clipMsg && <p style={{ fontSize: '0.8rem', color: 'var(--primary)', margin: '10px 0 0' }}>{clipMsg}</p>}
            {error && (
              <p style={{ fontSize: '0.8rem', color: 'var(--danger, #ef4444)', display: 'flex', alignItems: 'center', gap: '6px', margin: '10px 0 0' }}>
                <AlertTriangle size={14} /> {error}
              </p>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px' }}>
              <span style={{ color: 'var(--text-muted)' }}>Total</span>
              <strong style={{ fontSize: '1.2rem', color: 'var(--success)' }}>{money(total)}</strong>
            </div>

            <button className="btn btn-primary" style={{ width: '100%', marginTop: '10px' }} onClick={handleCharge} disabled={processing}>
              <CreditCard size={16} /> {processing ? 'Procesando...' : 'Cobrar con tarjeta'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}