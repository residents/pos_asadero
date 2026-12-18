// SyncStatus.jsx - Indicador de estado de sincronización y modo offline
import { useEffect, useState } from 'react';
import { WifiOff, Wifi, RefreshCw, AlertCircle } from 'lucide-react';
import Swal from 'sweetalert2';
import { onSyncStatusChange, getSyncStatus, syncNow } from '../db/syncQueue';

export default function SyncStatus() {
  const [status, setStatus] = useState(getSyncStatus() || 'idle');
  const [lastSync, setLastSync] = useState(null);

  useEffect(() => {
    const unsubscribe = onSyncStatusChange((newStatus) => {
      setStatus(newStatus);
      if (newStatus === 'online') setLastSync(new Date().toISOString());
    });
    return unsubscribe;
  }, []);

  const handleRetry = async () => {
    await syncNow();
  };

  const handleShowDetails = async () => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'No configurada';
    const iconHtml = status === 'online' ? '✅' : status === 'offline' ? '📡' : status === 'error' ? '⚠️' : 'ℹ️';

    await Swal.fire({
      title: `${iconHtml} Estado de Sincronización`,
      html: `
        <div style="text-align: left; font-size: 13px; line-height: 1.6;">
          <div style="margin-bottom: 8px;"><strong>Estado:</strong> ${labelMap[status] || 'Estado'}</div>
          <div style="margin-bottom: 8px;"><strong>Servidor Supabase:</strong> <code style="word-break: break-all;">${supabaseUrl}</code></div>
          ${lastSync ? `<div style="margin-bottom: 8px;"><strong>Última sincronización:</strong> ${new Date(lastSync).toLocaleString()}</div>` : ''}
          ${status === 'error' || status === 'offline' ? `<div style="margin-bottom: 8px; color: var(--danger, #ef4444);"><strong>Nota:</strong> No hay conexión con el servidor. Los cambios se guardan localmente y se sincronizan al recuperar la conexión.</div>` : ''}
        </div>
      `,
      confirmButtonText: status === 'offline' || status === 'error' ? 'Reintentar ahora' : 'Entendido',
      confirmButtonColor: 'var(--primary)',
      customClass: { popup: 'swal-dark' },
      showCancelButton: status === 'offline' || status === 'error',
      cancelButtonText: 'Cerrar',
      cancelButtonColor: 'var(--text-muted)',
    }).then((result) => {
      if (result.isConfirmed && (status === 'offline' || status === 'error')) {
        handleRetry();
      }
    });
  };

  const iconMap = {
    online: <Wifi size={16} className="text-success" />,
    offline: <WifiOff size={16} className="text-error" />,
    syncing: <RefreshCw size={16} className="text-warning animate-spin" />,
    error: <AlertCircle size={16} className="text-error" />,
    idle: <Wifi size={16} className="text-muted" />,
  };

  const labelMap = {
    online: 'Sincronizado',
    offline: 'Sin conexión',
    syncing: 'Sincronizando…',
    error: 'Error de sincronización',
    idle: 'Listo',
  };

  const bgColor = status === 'offline' || status === 'error'
    ? 'rgba(239, 68, 68, 0.9)'
    : status === 'syncing'
      ? 'rgba(245, 158, 11, 0.9)'
      : 'rgba(16, 185, 129, 0.9)';

  const divStyle = {
    position: 'fixed',
    bottom: '10px',
    right: '10px',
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

  return (
    <div className="sync-status" style={divStyle}
      onClick={handleShowDetails}
    >
      {iconMap[status] || iconMap.idle}
      <span>{labelMap[status] || 'Estado'}</span>
      {status === 'syncing' && <span style={{ fontSize: '10px', opacity: 0.8 }}>•</span>}
    </div>
  );
}
