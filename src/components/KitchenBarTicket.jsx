import { printStationReceipt as printStationReceiptSvc } from '../services/printProxy';
import { printTicket } from '../services/printProxy';

const buildTicketHtml = (order, station) => {
  const isKitchen = station === 'kitchen';
  const items = (order.items || []).filter((it) => {
    const dest = it.destination || (it.product?.type === 'bebida' ? 'bar' : 'kitchen');
    return dest === station;
  });
  if (!items.length) return null;

  const headerTitle = isKitchen ? 'COCINA' : 'BARRA';
  const orderCode = order.orderNumber || `CMD-${order.id}`;
  const rows = items.map(it => {
    const modifiers = it.selectedModifiers && it.selectedModifiers.length > 0
      ? `<div style="font-size:11px;color:#6b7280;margin-top:1px;">&nbsp;&nbsp;+ ${it.selectedModifiers.join(', ')}</div>`
      : '';
    const details = it.notes
      ? `<div style="font-size:11px;color:#6b7280;margin-top:1px;">&nbsp;&nbsp;Detalles: ${it.notes}</div>`
      : '';
    return `<tr><td style="padding:3px 0;border-bottom:1px dashed #bbb"><div style="font-size:13px;font-weight:700">${it.quantity}x ${it.product?.name || ''}</div>${modifiers}${details}</td></tr>`;
  }).join('');

  return `<!doctype html><html><head><meta charset="utf-8"><title>${headerTitle} ${orderCode}</title>
  <style>
    @page { size: 58mm auto; margin: 0; }
    body { font-family: monospace, monospace; font-size: 12px; width: 58mm; margin: 0; padding: 6px; color: #000; background: #fff; }
    h2 { text-align: center; margin: 2px 0; font-size: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    td { padding: 2px 0; font-size: 12px; }
    .center { text-align: center; }
    hr { border: none; border-top: 1px dashed #000; margin: 5px 0; }
  </style></head>
  <body>
  <div class="ticket-print" id="ticket-print">
  <div class="center" style="font-size:8px;color:#ccc">.</div>
  <div class="center" style="font-size:8px;color:#ccc">.</div>
  <div class="center" style="font-size:8px;color:#ccc">.</div>
  <h2>${headerTitle}</h2>
  <div class="center">${orderCode}<br>${new Date(order.createdAt || Date.now()).toLocaleString('es-MX')}</div>
  <div>Mesa: ${order.table || '-'}</div>
  <div>Cliente: ${order.client || 'Anónimo'}</div>
  <div>Mesero: ${order.waiterName || '-'}</div>
  <hr>
  <table>${rows}</table>
  <hr>
  <div class="center" style="font-size:8px;color:#ccc">.</div>
  <div class="center" style="font-size:8px;color:#ccc">.</div>
  <div class="center" style="font-size:8px;color:#ccc">.</div>
  <div class="center" style="font-size:9px">─────────────────────</div>
  </div>
  </body></html>`;
};

export async function printStationTicket(order, station) {
  const html = buildTicketHtml(order, station);
  if (!html) return;

  const orderData = {
    orderCode: order.orderNumber || `CMD-${order.id}`,
    mesa: order.table || '-',
    cliente: order.client || 'Anónimo',
    mesero: order.waiterName || '-'
  };

  await printTicket(html, orderData);
}

export async function printKitchenBarTickets(order, paymentMethod) {
  await printStationTicket(order, 'kitchen');
  await printStationTicket(order, 'bar');
}

const stationForItem = (it) => {
  const dest = it.destination || (it.product?.type === 'bebida' ? 'bar' : 'kitchen');
  return dest;
};

export function buildStationReceiptData(order, station, changedItems = null) {
  const items = (order.items || []).filter((it) => {
    const dest = stationForItem(it);
    return dest === station;
  });

  const stationItems = (changedItems || items).map(it => ({
    name: it.product?.name || it.name || '',
    quantity: it.quantity || 1,
    modifiers: it.selectedModifiers || [],
    notes: it.notes || null,
    type: it.type || undefined,
    destination: stationForItem(it)
  }));

  return {
    type: 'print_station',
    station,
    title: station === 'kitchen' ? 'COCINA' : 'BARRA',
    order: {
      orderNumber: order.orderNumber || `CMD-${order.id}`,
      table: order.table || '-',
      client: order.client || 'Anónimo',
      waiterName: order.waiterName || '-',
      createdAt: order.createdAt || Date.now(),
      items: stationItems
    }
  };
}

export async function printStationReceipt(order, station, changedItems = null) {
  const receiptData = buildStationReceiptData(order, station, changedItems);
  if (!receiptData.order.items || receiptData.order.items.length === 0) return;
  await printStationReceiptSvc(receiptData);
}
