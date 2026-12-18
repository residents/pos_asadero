// SWUpdateNotifier.jsx - Notifica cuando hay una nueva versión de la PWA disponible
// y permite recargar para forzar la actualización de archivos
import { useEffect, useState } from 'react';
import { RefreshCw, X, AlertTriangle } from 'lucide-react';

export default function SWUpdateNotifier() {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    const handleUpdate = () => {
      setUpdateAvailable(true);
    };

    window.addEventListener('pwa-update-available', handleUpdate);
    return () => window.removeEventListener('pwa-update-available', handleUpdate);
  }, []);

  const handleReload = () => {
    // Forzar recarga para activar el nuevo Service Worker
    window.location.reload();
  };

  const handleDismiss = () => {
    setUpdateAvailable(false);
  };

  if (!updateAvailable) return null;

  return (
    <div className="pwa-update-banner" style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 9999,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '10px 16px',
      background: 'var(--primary, #8b5cf6)',
      color: '#fff',
      fontSize: '13px',
      boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
    }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <AlertTriangle size={16} />
        <span>Nueva versión disponible</span>
      </div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          onClick={handleDismiss}
          style={{
            background: 'transparent',
            border: '1px solid rgba(255,255,255,0.5)',
            color: '#fff',
            padding: '6px 12px',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '12px',
          }}
        >
          Después
        </button>
        <button
          onClick={handleReload}
          style={{
            background: '#fff',
            color: 'var(--primary, #8b5cf6)',
            border: 'none',
            padding: '6px 12px',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: '600',
          }}
        >
          <RefreshCw size={14} style={{ marginRight: '6px' }} />
          Actualizar
        </button>
      </div>
    </div>
  );
}
