import { useState, useEffect, useRef } from 'react';
import { X, Printer, CreditCard, Banknote, AlertTriangle } from 'lucide-react';
import { payOrder, clipCharge, pollClipStatus, getClipDevices, getClipLatest, getOrder, subscribeOrder } from '../services/restaurantService';
import { printReceipt } from '../services/printProxy';

const money = (n) => `$${Number(n || 0).toFixed(2)}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function waitForOrderStatus(orderId, { timeoutMs = 180000 } = {}) {
  return new Promise((resolve) => {
    let done = false;
    let iv = null;
    let unsub = null;
    const finish = (status) => {
      if (done) return;
      done = true;
      if (iv) clearInterval(iv);
      try { unsub?.(); } catch { /* ignore */ }
      resolve(status);
    };
    unsub = subscribeOrder(orderId, (row) => {
      if (row?.status === 'pagado' || row?.status === 'cancelado') finish(row.status);
    });
    const poll = async () => {
      const o = await getOrder(orderId);
      if (o && (o.status === 'pagado' || o.status === 'cancelado')) finish(o.status);
    };
    iv = setInterval(poll, 3000);
    poll();
    setTimeout(() => finish('timeout'), timeoutMs);
  });
}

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

export const printChargeTicket = async (order) => {
  const receiptData = {
    order: {
      orderNumber: order.orderNumber || `CMD-${order.id}`,
      table: order.table || '-',
      client: order.client || 'Anónimo',
      waiterName: order.waiterName || '-',
      createdAt: order.createdAt || Date.now(),
      items: (order.items || []).map(it => ({
        name: it.product?.name || '',
        quantity: it.quantity || 1,
        price: Number(it.product?.price || 0) * (it.quantity || 1)
      })),
      total: Number(order.total || 0),
      title: 'ASADERO TIO MARKOS',
      thanks: '¡Gracias por su visita!'
    }
  };
  await printReceipt(receiptData);
};

export default function TicketModal({ order, onClose, onPaid }) {
  const [tipMode, setTipMode] = useState('percent');
  const [tipFixed, setTipFixed] = useState(order.tip || 0);
  const [tipPercent, setTipPercent] = useState(0);
  const tipInputRef = useRef(null);
  const [method, setMethod] = useState('cash');
  const [received, setReceived] = useState('');
  const [processing, setProcessing] = useState(false);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState('');
  const [clipMsg, setClipMsg] = useState('');
  const [devices, setDevices] = useState([]);
  const [selectedSerial, setSelectedSerial] = useState('');
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [deviceError, setDeviceError] = useState('');

  const subtotal = Number(order.total || 0);
  const tip = method === 'cash'
    ? (tipMode === 'percent' ? subtotal * (Number(tipPercent) || 0) / 100 : (Number(tipFixed) || 0))
    : 0;
  const total = subtotal + tip;
  const receivedNum = Number(received) || 0;
  const change = method === 'cash' ? receivedNum - total : 0;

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

  useEffect(() => {
    if (method === 'card') loadDevices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method]);

  const handlePrint = async () => {
    setProcessing(true);
    try {
      await printChargeTicket(order);
    } catch (err) {
      console.error('[TicketModal] Error imprimiendo ticket de cobro:', err);
      if (!confirm('No se pudo imprimir el ticket de cobro. ¿Continuar de todos modos?')) {
        setProcessing(false);
        return;
      }
    } finally {
      setProcessing(false);
    }
  };

  const printChargeTicketAuto = async () => {
    try {
      await printChargeTicket(order);
    } catch (err) {
      console.error('[TicketModal] Error imprimiendo ticket de cobro (auto):', err);
    }
  };

  const finishSuccess = () => {
    setPaid(true);
    setClipMsg('');
    setError('');
  };

  const handleCharge = async () => {
    setError('');
    setClipMsg('');
    if (method === 'cash' && receivedNum < total) {
      setError('El monto recibido es menor al total a cobrar.');
      return;
    }
    setProcessing(true);
    try {
      if (method === 'card') {
        setClipMsg('Enviando solicitud a la terminal Clip...');
        const serial = (selectedSerial || '').trim();
        const detail = order.items.map((it) => `${it.quantity}x ${it.product?.name || ''}`).join(', ');
        const reference = [
          `CMD-${order.id}`,
          detail ? `Detalle: ${detail}` : '',
          tip > 0 ? `Propina: ${money(tip)}` : '',
        ].filter(Boolean).join(' | ').slice(0, 180);
        const intent = await clipCharge(total, reference, serial || undefined, order.id);
        let pinpadRequestId = intent?.pinpadRequestId || intent?.id || null;

        if (!pinpadRequestId && serial) {
          setClipMsg('Consultando el folio en la terminal...');
          for (let i = 0; i < 3 && !pinpadRequestId; i++) {
            await sleep(2000);
            const latest = await getClipLatest(serial);
            pinpadRequestId = latest?.pinpadRequestId || latest?.id || null;
          }
        }

        if (pinpadRequestId) {
          setClipMsg('Esperando el pago en la terminal (apaga la terminal para cancelar)...');
          const result = await pollClipStatus(pinpadRequestId, { intervalMs: 2000, timeoutMs: 180000 });
          const status = String(result?.status || '').toUpperCase();
          if (status === 'APPROVED') {
            setClipMsg('Pago aprobado. Registrando...');
            await payOrder(order.id, {
              tip: Number(tip) || 0,
              paymentMethod: 'card',
              amountReceived: total,
              change: 0,
              tableName: order.table,
            });
            await printChargeTicketAuto();
            finishSuccess();
            return;
          } else if (status === 'REJECTED') {
            throw new Error('Pago rechazado en la terminal.');
          } else if (status === 'CANCELED') {
            throw new Error('Pago cancelado en la terminal.');
          } else {
            throw new Error('Tiempo agotado esperando el pago en la terminal.');
          }
        } else {
          setClipMsg('Esperando confirmación de la terminal...');
          const finalStatus = await waitForOrderStatus(order.id, { timeoutMs: 180000 });
          if (finalStatus === 'pagado') {
            await printChargeTicketAuto();
            finishSuccess();
            return;
          } else if (finalStatus === 'cancelado') {
            throw new Error('La orden fue cancelada.');
          } else {
            throw new Error('La terminal recibi\u00f3 el cobro; la orden se actualizar\u00e1 al confirmar.');
          }
        }
      } else {
        const paymentMethod = method === 'cash' ? 'cash' : 'transfer';
        await payOrder(order.id, {
          tip: Number(tip) || 0,
          paymentMethod,
          amountReceived: method === 'cash' ? receivedNum : total,
          change: method === 'cash' ? change : 0,
          tableName: order.table,
        });
        await printChargeTicketAuto();
        finishSuccess();
        return;
      }
    } catch (err) {
      console.error(err);
      setError(err.message || 'No se pudo cobrar');
    } finally {
      setProcessing(false);
      setClipMsg('');
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 130, padding: '20px' }}>
      <div className="card" style={{ width: '100%', maxWidth: '420px', background: 'var(--surface)', maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0 }}>Cobrar Orden</h3>
          <button className="btn btn-outline" style={{ padding: '4px 8px' }} onClick={paid ? onPaid : onClose} disabled={processing}><X size={16} /></button>
        </div>

        <div style={{ border: '1px dashed var(--border)', borderRadius: '8px', padding: '12px', marginBottom: '14px', fontFamily: 'monospace', fontSize: '0.8rem' }}>
          <div style={{ textAlign: 'center', fontWeight: 700, marginBottom: '6px' }}>ASADERO · {order.orderNumber || order.id}</div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Mesa:</span><span>{order.table}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Cliente:</span><span>{order.client}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Mesero:</span><span>{order.waiterName}</span></div>
          <hr style={{ border: 'none', borderTop: '1px dashed var(--border)', margin: '8px 0' }} />
          {order.items.map(it => (
            <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{it.quantity}x {it.product?.name}</span>
              <span>{money(Number(it.product?.price) * it.quantity)}</span>
            </div>
          ))}
          <hr style={{ border: 'none', borderTop: '1px dashed var(--border)', margin: '8px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}><span>Total</span><span>{money(order.total)}</span></div>
        </div>

        <div style={{ marginBottom: '12px' }}>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>M\u00e9todo</label>
          {paid ? (
            <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>
              {method === 'cash' ? 'Efectivo' : method === 'card' ? 'Tarjeta' : 'Transferencia'}
            </div>
          ) : (
            <select className="input-base" value={method} onChange={(e) => setMethod(e.target.value)} disabled={processing}>
              <option value="cash">Efectivo</option>
              <option value="card">Tarjeta</option>
              <option value="transfer">Transferencia</option>
            </select>
          )}
          {method === 'card' && (
            <small style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>La propina se captura en la terminal.</small>
          )}
        </div>

        {method === 'cash' && (
          <div style={{ marginBottom: '12px' }}>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Propina</label>
            {paid ? (
              <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>{tip > 0 ? money(tip) : 'Sin propina'}</div>
            ) : (
              <>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <select
                    className="input-base"
                    style={{ width: '110px' }}
                    value={tipMode}
                    onChange={(e) => setTipMode(e.target.value)}
                    disabled={processing}
                  >
                    <option value="fixed">Fija ($)</option>
                    <option value="percent">% Porcentaje</option>
                  </select>
                  <input
                    ref={tipInputRef}
                    className="input-base"
                    type="number"
                    min="0"
                    step={tipMode === 'percent' ? '1' : '0.01'}
                    value={tipMode === 'percent' ? tipPercent : tipFixed}
                    onChange={(e) => tipMode === 'percent' ? setTipPercent(e.target.value) : setTipFixed(e.target.value)}
                    disabled={processing}
                  />
                </div>
                {tipMode === 'percent' && (
                  <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`btn ${Number(tipPercent) === 0 ? 'btn-primary' : 'btn-outline'}`}
                      style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                      onClick={() => setTipPercent(0)}
                      disabled={processing}
                    >
                      Sin propina
                    </button>
                    {[10, 15, 20].map((p) => (
                      <button
                        key={p}
                        type="button"
                        className={`btn ${Number(tipPercent) === p ? 'btn-primary' : 'btn-outline'}`}
                        style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                        onClick={() => setTipPercent(p)}
                        disabled={processing}
                      >
                        {p}%
                      </button>
                    ))}
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                      onClick={() => { setTipPercent(''); setTimeout(() => tipInputRef.current?.focus(), 0); }}
                      disabled={processing}
                    >
                      Otro
                    </button>
                  </div>
                )}
                {tip > 0 && (
                  <small style={{ fontSize: '0.72rem', color: 'var(--success)' }}>Propina: {money(tip)}</small>
                )}
              </>
            )}
          </div>
        )}

        {method === 'cash' && (
          <div style={{ marginBottom: '12px' }}>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Monto recibido</label>
            {paid ? (
              <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>{money(receivedNum)}</div>
            ) : (
              <input className="input-base" type="number" min="0" step="0.01" value={received} onChange={(e) => setReceived(e.target.value)} placeholder="0.00" disabled={processing} />
            )}
          </div>
        )}

        {method === 'card' && (
          <div style={{ marginBottom: '12px' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Terminal: {loadingDevices
                ? 'buscando...'
                : (devices.find((d) => d.serial === selectedSerial)?.name || selectedSerial || 'configurada por defecto')}
            </span>
            {deviceError && (
              <p style={{ fontSize: '0.72rem', color: 'var(--danger, #ef4444)', margin: '4px 0 0' }}>{deviceError}</p>
            )}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
          <span style={{ color: 'var(--text-muted)' }}>Total a cobrar</span>
          <strong style={{ fontSize: '1.2rem', color: 'var(--success)' }}>{money(total)}</strong>
        </div>
        {method === 'cash' && received !== '' && (
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
            <span style={{ color: 'var(--text-muted)' }}>Cambio</span>
            <strong style={{ color: change < 0 ? 'var(--danger, #ef4444)' : 'var(--primary)' }}>{money(change)}</strong>
          </div>
        )}

        {paid && (
          <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(34,197,94,0.15)', color: 'var(--success)', fontWeight: 700, marginBottom: '10px', textAlign: 'center' }}>
            Pago exitoso
          </div>
        )}

        {clipMsg && (
          <p style={{ fontSize: '0.8rem', color: 'var(--primary)', margin: '0 0 8px' }}>
            {clipMsg}
          </p>
        )}

        {error && (
          <p style={{ fontSize: '0.8rem', color: 'var(--danger, #ef4444)', display: 'flex', alignItems: 'center', gap: '6px', margin: '0 0 8px' }}>
            <AlertTriangle size={14} /> {error}
          </p>
        )}

        <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={handlePrint} disabled={processing}>
            <Printer size={16} /> Imprimir
          </button>
          {paid ? (
            <button className="btn btn-primary" style={{ flex: 1.5 }} onClick={onPaid}>
              Cerrar
            </button>
          ) : (
            <button className="btn btn-primary" style={{ flex: 1.5 }} onClick={handleCharge} disabled={processing}>
              {method === 'card' ? <CreditCard size={16} /> : method === 'transfer' ? <CreditCard size={16} /> : <Banknote size={16} />}
              {processing ? 'Procesando...' : 'Cobrar'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
