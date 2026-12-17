import { useState } from 'react';
import { X } from 'lucide-react';
import { printStationReceipt } from './KitchenBarTicket';

const stationForItem = (it) => {
  const dest = it.destination || (it.product?.type === 'bebida' ? 'bar' : 'kitchen');
  return dest;
};

export default function OrderConfirmationModal({ order, onClose, onConfirmed, changedItemsByStation = { kitchen: [], bar: [] } }) {
  const [saving, setSaving] = useState(false);
  const [kitchenPrinted, setKitchenPrinted] = useState(false);
  const [barraPrinted, setBarraPrinted] = useState(false);

  console.log('[OrderConfirmationModal] render, order:', order, 'changedItemsByStation:', changedItemsByStation);

  const items = order.items || [];
  const foodItems = items.filter(it => stationForItem(it) === 'kitchen');
  const drinkItems = items.filter(it => stationForItem(it) === 'bar');

  const hasFood = foodItems.length > 0;
  const hasDrink = drinkItems.length > 0;

  const printKitchen = async () => {
    console.log('[OrderConfirmationModal] printKitchen called');
    setSaving(true);
    try {
      const changedKitchen = (changedItemsByStation.kitchen || []).filter(it => it.type !== 'cancelled');
      const itemsToPrint = changedKitchen.length > 0 ? changedKitchen : foodItems;
      if (itemsToPrint.length === 0) {
        setKitchenPrinted(true);
        setSaving(false);
        return;
      }
      await printStationReceipt(order, 'kitchen', itemsToPrint);
      setKitchenPrinted(true);
    } catch (err) {
      console.error('[OrderConfirmationModal] printKitchen failed:', err?.message || err);
      const continueAnyway = window.confirm('Error al imprimir cocina: ' + (err?.message || err) + '\n¿Reintentar?');
      if (continueAnyway) {
        setSaving(false);
        return printKitchen();
      }
      setSaving(false);
      return;
    }
    setSaving(false);
  };

  const printBarra = async () => {
    console.log('[OrderConfirmationModal] printBarra called');
    setSaving(true);
    try {
      const changedBarra = (changedItemsByStation.bar || []).filter(it => it.type !== 'cancelled');
      const itemsToPrint = changedBarra.length > 0 ? changedBarra : drinkItems;
      if (itemsToPrint.length === 0) {
        setBarraPrinted(true);
        setSaving(false);
        return;
      }
      await printStationReceipt(order, 'bar', itemsToPrint);
      setBarraPrinted(true);
    } catch (err) {
      console.error('[OrderConfirmationModal] printBarra failed:', err?.message || err);
      const continueAnyway = window.confirm('Error al imprimir barra: ' + (err?.message || err) + '\n¿Reintentar?');
      if (continueAnyway) {
        setSaving(false);
        return printBarra();
      }
      setSaving(false);
      return;
    }
    setSaving(false);
  };

  const finalize = async () => {
    console.log('[OrderConfirmationModal] finalize called');
    setSaving(true);
    try {
      onConfirmed?.();
    } catch (err) {
      console.error('Error al confirmar orden:', err);
      alert('No se pudo guardar la orden.');
    } finally {
      setSaving(false);
      onClose?.();
    }
  };

  const renderItems = (list, label) => (
    <div key={label} style={{ marginBottom: '12px' }}>
      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '6px', textTransform: 'uppercase' }}>{label}</div>
      {list.map((it, i) => (
        <div key={i} style={{ borderBottom: '1px dashed #bbb', padding: '6px 0', fontSize: '0.85rem' }}>
          <div style={{ fontWeight: 700 }}>{it.quantity}x {it.product?.name || ''}</div>
          {it.selectedModifiers && it.selectedModifiers.length > 0 && (
            <div style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '2px' }}>+ {it.selectedModifiers.join(', ')}</div>
          )}
          {it.notes && (
            <div style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '2px' }}>Detalles: {it.notes}</div>
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 140, padding: '20px' }}>
      <div className="card" style={{ width: '100%', maxWidth: '420px', background: 'var(--surface)', maxHeight: '85vh', overflowY: 'auto', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{order.orderNumber || `CMD-${order.id}`}</h3>
          <button className="btn btn-outline" style={{ padding: '4px 8px' }} onClick={onClose}><X size={16} /></button>
        </div>

        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
          <div>Mesa: {order.table || '-'}</div>
          <div>Mesero: {order.waiterName || '-'}</div>
        </div>

        {hasFood && renderItems(foodItems, 'Alimentos')}
        {hasDrink && renderItems(drinkItems, 'Bebidas')}

        <div style={{ marginTop: '14px', display: 'flex', gap: '8px', flexDirection: 'column' }}>
          {hasFood && (
            <button
              className={`btn ${kitchenPrinted ? 'btn-success' : 'btn-primary'}`}
              style={{ padding: '8px 12px', fontSize: '0.85rem' }}
              onClick={printKitchen}
              disabled={saving}
            >
              {saving ? 'Procesando...' : kitchenPrinted ? '✔ Cocina Impresa' : 'Imprimir Cocina'}
            </button>
          )}
          {hasDrink && (
            <button
              className={`btn ${barraPrinted ? 'btn-success' : 'btn-primary'}`}
              style={{ padding: '8px 12px', fontSize: '0.85rem' }}
              onClick={printBarra}
              disabled={saving}
            >
              {saving ? 'Procesando...' : barraPrinted ? '✔ Barra Impresa' : 'Imprimir Barra'}
            </button>
          )}
          {!hasFood && !hasDrink && (
            <button
              className="btn btn-primary"
              style={{ padding: '8px 12px', fontSize: '0.85rem' }}
              onClick={finalize}
              disabled={saving}
            >
              {saving ? 'Procesando...' : 'Guardar Orden'}
            </button>
          )}
          <button
            className="btn btn-outline"
            style={{ padding: '8px 12px', fontSize: '0.85rem' }}
            onClick={finalize}
            disabled={saving}
          >
            {saving ? 'Procesando...' : 'Finalizar'}
          </button>
        </div>
      </div>
    </div>
  );
}
