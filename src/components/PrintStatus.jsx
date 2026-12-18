// PrintStatus.jsx - Indicador de estado de la impresora térmica vía proxy
import { useEffect, useState } from 'react';
import { Printer, AlertCircle, XCircle } from 'lucide-react';
import Swal from 'sweetalert2';
import { printProxy } from '../services/printProxy';

export default function PrintStatus() {
  const [status, setStatus] = useState(printProxy.getStatus() || 'disconnected');
  const [printerConnected, setPrinterConnected] = useState(null);

  useEffect(() => {
    const interval = setInterval(() => {
      setStatus(printProxy.getStatus() || 'disconnected');
    }, 2000);

    const pingPrinter = async () => {
      if (printProxy.isReady()) {
        try {
          const connected = await printProxy.ping();
          setPrinterConnected(connected);
        } catch {
          setPrinterConnected(false);
        }
      } else {
        setPrinterConnected(false);
      }
    };

    pingPrinter();
    const pingInterval = setInterval(pingPrinter, 10000);

    return () => {
      clearInterval(interval);
      clearInterval(pingInterval);
    };
  }, []);

  const isOnline = status === 'connected' && printerConnected !== false;

  const labelMap = {
    connected: printerConnected ? 'Impresora lista' : 'Impresora desconectada',
    connecting: 'Conectando impresora…',
    disconnected: 'Impresora desconectada',
    error: 'Error de impresora',
    idle: 'Impresora desconectada',
  };

  const iconMap = {
    connected: printerConnected ? <Printer size={16} className="text-success" /> : <XCircle size={16} className="text-error" />,
    connecting: <Printer size={16} className="text-warning animate-spin" />,
    disconnected: <XCircle size={16} className="text-error" />,
    error: <AlertCircle size={16} className="text-error" />,
    idle: <XCircle size={16} className="text-muted" />,
  };

  const bgColor = isOnline
    ? 'rgba(16, 185, 129, 0.9)'
    : status === 'connecting'
      ? 'rgba(245, 158, 11, 0.9)'
      : 'rgba(239, 68, 68, 0.9)';

  const divStyle = {
    position: 'fixed',
    bottom: '10px',
    right: '140px',
    zIndex: 1000,
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 12px',
    borderRadius: '20px',
    background: bgColor,
    color: '#fff',
    fontSize: '12px',
    fontWeight: '600',
    boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
    cursor: 'pointer',
    transition: 'opacity 0.3s',
  };

  const handleShowDetails = async () => {
    const proxyUrl = printProxy.url || 'ws://localhost:8080';
    const httpUrl = proxyUrl.replace('ws://', 'http://').replace('wss://', 'https://');
    const iconHtml = isOnline ? '✅' : status === 'connecting' ? '🔄' : '❌';

    await Swal.fire({
      title: `${iconHtml} Estado de la Impresora`,
      html: `
        <div style="text-align: left; font-size: 13px; line-height: 1.6;">
          <div style="margin-bottom: 8px;"><strong>Estado:</strong> ${labelMap[status] || 'Estado impresora'}</div>
          <div style="margin-bottom: 8px;"><strong>Proxy WebSocket:</strong> <code style="word-break: break-all;">${proxyUrl}</code></div>
          <div style="margin-bottom: 8px;"><strong>Health Check:</strong> <code style="word-break: break-all;">${httpUrl}/health</code></div>
          <div style="margin-bottom: 8px;"><strong>Impresora:</strong> ${printerConnected === true ? 'Conectada y lista' : printerConnected === false ? 'No responde / no conectada' : 'Verificando…'}</div>
          ${!isOnline ? `<div style="margin-bottom: 8px; color: var(--danger, #ef4444);"><strong>Nota:</strong> La impresora no está disponible. Las órdenes no se imprimirán hasta restablecer la conexión con el proxy en ${proxyUrl}.</div>` : ''}
        </div>
      `,
      confirmButtonText: 'Entendido',
      confirmButtonColor: 'var(--primary)',
      customClass: { popup: 'swal-dark' },
    });
  };

  return (
    <div className="print-status" style={divStyle}
      onClick={handleShowDetails}
    >
      {iconMap[status] || iconMap.idle}
      <span>{labelMap[status] || 'Impresora'}</span>
    </div>
  );
}
