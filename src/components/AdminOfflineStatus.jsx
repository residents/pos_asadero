// AdminOfflineStatus.jsx - Panel de estado offline para el módulo administrativo
import { useState, useEffect, useCallback } from 'react';
import { Wifi, WifiOff, RefreshCw, AlertCircle, CheckCircle2, Clock, Database, Wand2, Trash2, Users, ShoppingBag, User } from 'lucide-react';
import Swal from 'sweetalert2';
import {
  onSyncStatusChange, getSyncStatus, syncNow, startSync, stopSync,
  SYNC_STATUS,
} from '../db/syncQueue';
import {
  getAll, getPendingSync, getFailedSync, STORES,
} from '../db/localStore';

export default function AdminOfflineStatus() {
  const [status, setStatus] = useState(getSyncStatus() || SYNC_STATUS.IDLE);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [stats, setStats] = useState({
    categories: 0,
    products: 0,
    tables: 0,
    clients: 0,
    orders: 0,
    staff: 0,
    pendingSync: 0,
    failedSync: 0,
  });
  const [lastSync, setLastSync] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const loadStats = useCallback(async () => {
    try {
      const [cats, prods, tables, clients, orders, staff] = await Promise.all([
        getAll(STORES.CATEGORIES),
        getAll(STORES.PRODUCTS),
        getAll(STORES.TABLES),
        getAll(STORES.CLIENTS),
        getAll(STORES.ORDERS),
        getAll(STORES.STAFF),
      ]);

      const pending = await getPendingSync();
      const failed = await getFailedSync();

      setStats({
        categories: cats.filter(c => c.is_active !== false).length,
        products: prods.filter(p => p.is_active !== false).length,
        tables: tables.filter(t => t.is_active !== false).length,
        clients: clients.length,
        orders: orders.length,
        staff: staff.length,
        pendingSync: pending.length,
        failedSync: failed.length,
      });
    } catch (err) {
      console.error('[AdminOfflineStatus] Error cargando stats:', err.message);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onSyncStatusChange((newStatus) => {
      setStatus(newStatus);
      if (newStatus === SYNC_STATUS.ONLINE) {
        setLastSync(new Date().toISOString());
        loadStats();
      }
      if (newStatus === SYNC_STATUS.SYNCING) setIsSyncing(true);
      if (newStatus === SYNC_STATUS.IDLE || newStatus === SYNC_STATUS.ERROR) setIsSyncing(false);
    });

    window.addEventListener('online', () => setIsOnline(true));
    window.addEventListener('offline', () => setIsOnline(false));
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    loadStats();

    return () => {
      unsubscribe();
      window.removeEventListener('online', () => setIsOnline(true));
      window.removeEventListener('offline', () => setIsOnline(false));
    };
  }, [loadStats]);

  const handleForceSync = async () => {
    setIsSyncing(true);
    const result = await syncNow();
    setIsSyncing(false);
    if (result.offline) {
      Swal.fire({
        title: 'Sin conexión',
        text: 'No hay internet. Los cambios se guardarán localmente.',
        icon: 'warning',
        confirmButtonText: 'Entendido',
      });
    } else {
      Swal.fire({
        title: 'Sincronización completada',
        text: `${result.synced} exitosos, ${result.failed} fallidos.`,
        icon: result.failed > 0 ? 'warning' : 'success',
        confirmButtonText: 'Entendido',
      });
      loadStats();
    }
  };

  const handleRestartSync = () => {
    stopSync();
    startSync(30000);
    Swal.fire({
      title: 'Auto-sync reiniciado',
      text: 'Sincronización automática cada 30 segundos.',
      icon: 'success',
      confirmButtonText: 'Entendido',
    });
  };

  const handleClearFailed = async () => {
    const failed = await getFailedSync();
    for (const f of failed) {
      // Marcar como fallido para eliminar visualmente, los datos locales permanecen
      // No los eliminamos de IndexedDB para no perder información
    }
    await loadStats();
    Swal.fire({
      title: 'Operaciones fallidas revisadas',
      text: `${failed.length} operaciones revisadas. Los datos locales se conservan en IndexedDB.`,
      icon: 'info',
      confirmButtonText: 'Entendido',
    });
  };

  const statusConfig = {
    [SYNC_STATUS.ONLINE]: { label: 'Conectado', color: 'text-success', icon: <Wifi size={20} className="text-success" /> },
    [SYNC_STATUS.OFFLINE]: { label: 'Sin conexión', color: 'text-error', icon: <WifiOff size={20} className="text-error" /> },
    [SYNC_STATUS.SYNCING]: { label: 'Sincronizando…', color: 'text-warning', icon: <RefreshCw size={20} className="text-warning animate-spin" /> },
    [SYNC_STATUS.ERROR]: { label: 'Error de sincronización', color: 'text-error', icon: <AlertCircle size={20} className="text-error" /> },
    [SYNC_STATUS.IDLE]: { label: 'Inactivo', color: 'text-muted', icon: <Clock size={20} className="text-muted" /> },
  };

  const cfg = statusConfig[status] || statusConfig[SYNC_STATUS.IDLE];

  return (
    <div style={{ padding: '20px', maxWidth: '900px', margin: '0 auto' }}>
      <h2 style={{ marginBottom: '24px', color: 'var(--text)' }}>Estado de Sincronización Offline</h2>

      {/* Estado principal */}
      <div style={{
        display: 'flex', gap: '16px', marginBottom: '24px',
        background: 'var(--surface)', borderRadius: '10px', padding: '16px',
        border: '1px solid var(--border)',
      }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {cfg.icon}
          <span style={{ fontWeight: '700', fontSize: '1.1rem', color: 'var(--text)' }}>
            {cfg.label}
          </span>
        </div>
        <div style={{ flex: 1 }}></div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Última sincronización</div>
          <div style={{ fontSize: '0.9rem', fontWeight: '600' }}>
            {lastSync ? new Date(lastSync).toLocaleString() : 'Nunca'}
          </div>
        </div>
      </div>

      {/* Estadísticas de datos locales */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px', marginBottom: '24px' }}>
        {[stats.categories, stats.products, stats.tables, stats.clients, stats.orders, stats.staff].map((val, i) => {
          const labels = ['Categorías', 'Productos', 'Mesas', 'Clientes', 'Órdenes', 'Staff'];
          const icons = [Database, Database, Database, Users, ShoppingBag, User];
          const Icon = icons[i];
          return (
            <div key={i} style={{
              background: 'var(--surface)', borderRadius: '8px', padding: '12px',
              border: '1px solid var(--border)', textAlign: 'center'
            }}
            >
              <Icon size={18} style={{ color: 'var(--primary)', marginBottom: '6px' }} />
              <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--text)' }}>{val}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{labels[i]}</div>
            </div>
          );
        })}
      </div>

      {/* Cola de sincronización */}
      <div style={{
        background: 'var(--surface)', borderRadius: '10px', padding: '16px',
        border: '1px solid var(--border)', marginBottom: '24px',
      }}
      >
        <h3 style={{ margin: '0 0 12px', color: 'var(--text)', fontSize: '1rem' }}>Cola de Sincronización</h3>
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
          <div style={{
            padding: '10px 16px', borderRadius: '6px',
            background: stats.pendingSync > 0 ? 'rgba(245,158,11,0.1)' : 'rgba(16,185,129,0.1)',
            border: `1px solid ${stats.pendingSync > 0 ? 'var(--warning)' : 'var(--success)'}`,
          }}
          >
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>Pendientes</div>
            <div style={{ fontSize: '1.25rem', fontWeight: '700', color: stats.pendingSync > 0 ? 'var(--warning)' : 'var(--success)' }}>{stats.pendingSync}</div>
          </div>
          <div style={{
            padding: '10px 16px', borderRadius: '6px',
            background: stats.failedSync > 0 ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)',
            border: `1px solid ${stats.failedSync > 0 ? 'var(--danger)' : 'var(--success)'}`,
          }}
          >
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>Fallidos</div>
            <div style={{ fontSize: '1.25rem', fontWeight: '700', color: stats.failedSync > 0 ? 'var(--danger)' : 'var(--success)' }}>{stats.failedSync}</div>
          </div>
        </div>
        <div style={{ marginTop: '12px', display: 'flex', gap: '10px' }}>
          <button
            onClick={handleForceSync}
            disabled={isSyncing || !isOnline}
            className="btn"
            style={{
              background: isSyncing || !isOnline ? 'var(--border)' : 'var(--primary)',
              color: isSyncing || !isOnline ? 'var(--text-muted)' : '#fff',
              cursor: isSyncing || !isOnline ? 'not-allowed' : 'pointer',
            }}
          >
            {isSyncing ? 'Sincronizando…' : !isOnline ? 'Sin conexión' : 'Sincronizar ahora'}
          </button>
          <button
            onClick={handleRestartSync}
            className="btn btn-outline"
            style={{ padding: '8px 16px' }}
          >
            Reiniciar auto-sync
          </button>
          <button
            onClick={handleClearFailed}
            className="btn btn-outline"
            style={{ padding: '8px 16px' }}
          >
            Revisar fallidos
          </button>
        </div>
      </div>

      {/* Configuración para desconexión */}
      <div style={{
        background: 'var(--surface)', borderRadius: '10px', padding: '16px',
        border: '1px solid var(--border)',
      }}
      >
        <h3 style={{ margin: '0 0 12px', color: 'var(--text)', fontSize: '1rem' }}>Configuración para Desconexión</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '16px' }}>
          <div style={{ padding: '12px', background: 'rgba(139,92,246,0.05)', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <Wand2 size={16} style={{ color: 'var(--primary)', marginBottom: '8px' }} />
            <div style={{ fontWeight: '600', color: 'var(--text)', marginBottom: '4px' }}>Modo offline automático</div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
              Cuando no hay internet, las órdenes se guardan en IndexedDB y se sincronizan al volver.
            </div>
          </div>
          <div style={{ padding: '12px', background: 'rgba(139,92,246,0.05)', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <Clock size={16} style={{ color: 'var(--primary)', marginBottom: '8px' }} />
            <div style={{ fontWeight: '600', color: 'var(--text)', marginBottom: '4px' }}>Sincronización automática</div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
              Cada 30 segundos se revisa la conectividad y se envían los datos pendientes.
            </div>
          </div>
          <div style={{ padding: '12px', background: 'rgba(139,92,246,0.05)', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <Trash2 size={16} style={{ color: 'var(--primary)', marginBottom: '8px' }} />
            <div style={{ fontWeight: '600', color: 'var(--text)', marginBottom: '4px' }}>Recomendación</div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
              Cargue la app al menos una vez con internet para que el Service Worker cachee los archivos y funcione sin conexión.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
