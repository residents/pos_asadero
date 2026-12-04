import { useState } from 'react';
import { printStationReceipt } from './KitchenBarTicket';
import { printReceipt } from '../services/printProxy';
import { X, Utensils, Coffee, Receipt } from 'lucide-react';

export default function PrintOptionsModal({ order, onClose }) {
  const [printing, setPrinting] = useState(false);

  const handlePrintKitchen = async () => {
    const hasKitchenItems = order.items.some(item => 
      (item.destination || (item.product?.type === 'bebida' ? 'bar' : 'kitchen')) === 'kitchen'
    );
    if (!hasKitchenItems) {
      alert('No hay productos de cocina en esta orden');
      return;
    }
    setPrinting(true);
    try {
      await printStationReceipt(order, 'kitchen');
    } catch (err) {
      alert('Error imprimiendo comanda de cocina: ' + err.message);
    }
    setPrinting(false);
  };

  const handlePrintBar = async () => {
    const hasBarItems = order.items.some(item => 
      (item.destination || (item.product?.type === 'bebida' ? 'bar' : 'kitchen')) === 'bar'
    );
    if (!hasBarItems) {
      alert('No hay productos de barra en esta orden');
      return;
    }
    setPrinting(true);
    try {
      await printStationReceipt(order, 'bar');
    } catch (err) {
      alert('Error imprimiendo comanda de barra: ' + err.message);
    }
    setPrinting(false);
  };

  const handlePrintCharge = async () => {
    setPrinting(true);
    try {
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
    } catch (err) {
      alert('Error imprimiendo ticket de cobro: ' + err.message);
    }
    setPrinting(false);
  };

  const hasKitchenItems = order.items.some(item => 
    (item.destination || (item.product?.type === 'bebida' ? 'bar' : 'kitchen')) === 'kitchen'
  );
  const hasBarItems = order.items.some(item => 
    (item.destination || (item.product?.type === 'bebida' ? 'bar' : 'kitchen')) === 'bar'
  );

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 140, padding: '20px' }}>
      <div className="card" style={{ width: '100%', maxWidth: '380px', background: 'var(--surface)', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Imprimir Orden {order.orderNumber || order.id}</h3>
          <button className="btn btn-outline" style={{ padding: '4px 8px' }} onClick={onClose}><X size={16} /></button>
        </div>

        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
          <div>Mesa: {order.table || '-'}</div>
          <div>Cliente: {order.client || 'Anónimo'}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {hasKitchenItems && (
            <button 
              className="btn btn-primary" 
              style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              onClick={handlePrintKitchen}
              disabled={printing}
            >
              <Utensils size={18} /> Comanda de Cocina
            </button>
          )}

          {hasBarItems && (
            <button 
              className="btn btn-primary" 
              style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              onClick={handlePrintBar}
              disabled={printing}
            >
              <Coffee size={18} /> Comanda de Barra
            </button>
          )}

          <button 
            className="btn btn-success" 
            style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            onClick={handlePrintCharge}
            disabled={printing}
          >
            <Receipt size={18} /> Ticket de Cobro
          </button>

          <button 
            className="btn btn-outline" 
            style={{ padding: '10px 16px', marginTop: '8px' }}
            onClick={onClose}
            disabled={printing}
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}