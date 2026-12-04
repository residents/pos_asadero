import WebSocket from 'ws';

const ws = new WebSocket('ws://localhost:8080');

ws.on('open', () => {
  console.log('Connected to print proxy');
  
  const html = `<!doctype html><html><body><h2>COCINA</h2><div class="center">CMD-000001<br>04/12/2026 10:30:00</div><div>Mesa: Mesa 1</div><div>Cliente: Juan Pérez</div><div>Mesero: Edson</div><hr><table><tr><td>2x Hamburguesa</td></tr><tr><td>1x Papas</td></tr></table><hr></body></html>`;
  
  ws.send(JSON.stringify({
    type: 'print',
    html,
    orderData: { orderCode: 'CMD-000001', mesa: 'Mesa 1', cliente: 'Juan Pérez', mesero: 'Edson' }
  }));
});

ws.on('message', (data) => {
  console.log('Response:', data.toString());
});

ws.on('error', (err) => {
  console.error('Error:', err);
});

ws.on('close', () => {
  console.log('Connection closed');
  process.exit(0);
});

setTimeout(() => {
  console.log('Timeout - exiting');
  process.exit(0);
}, 15000);