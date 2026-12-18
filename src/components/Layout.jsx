import { useState, useEffect } from 'react';
import { Outlet, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import FloatingStationPanel from './FloatingStationPanel';
import SyncStatus from './SyncStatus';
import PrintStatus from './PrintStatus';
import SWUpdateNotifier from './SWUpdateNotifier';

const COLLAPSE_ROUTES = ['/mesero', '/barra', '/cocina'];

export default function Layout({ allowedRoles }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarVisible, setSidebarVisible] = useState(() => !COLLAPSE_ROUTES.includes(location.pathname));

  useEffect(() => {
    if (COLLAPSE_ROUTES.includes(location.pathname)) {
      setSidebarVisible(false);
    }
  }, [location.pathname]);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const role = user.role;
  const isAuthorized = allowedRoles ? (allowedRoles.includes(role) || role === 'administrativo') : true;

  if (!isAuthorized) {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', width: '100vw' }}>
        <div className="card" style={{ textAlign: 'center' }}>
          <h2>Acceso Denegado</h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>No tienes permisos para ver este módulo.</p>
          <button className="btn btn-primary" onClick={() => navigate(-1)}>Regresar</button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      {sidebarVisible && (
        <aside className="sidebar">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px' }}>
            <h2 style={{ color: 'var(--primary)', margin: 0 }}>Restau POS</h2>
            <button
              className="btn btn-outline"
              style={{ padding: '4px 8px' }}
              title="Ocultar menú"
              onClick={() => setSidebarVisible(false)}
            >
              <PanelLeftClose size={18} />
            </button>
          </div>
          <nav style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>

            {(role === 'administrativo') && (
              <button className="btn btn-outline" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/admin')}>📊 Panel Admin</button>
            )}
            {(role === 'administrativo' || role === 'mesero' || role === 'barra') && (
              <button className="btn btn-outline" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/mesero')}>📝 Órdenes</button>
            )}
            {(role === 'administrativo' || role === 'cocina') && (
              <button className="btn btn-outline" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/cocina')}>🍳 Cocina</button>
            )}
            {(role === 'administrativo' || role === 'barra') && (
              <button className="btn btn-outline" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/barra')}>🍸 Barra</button>
            )}
          </nav>

          <div style={{ marginTop: 'auto', borderTop: '1px solid var(--border)', paddingTop: '20px' }}>
            <div style={{ marginBottom: '15px' }}>
               <small style={{ color: 'var(--text-muted)' }}>Sesión activa:</small><br/>
               <strong>{user.name}</strong> <span className="badge badge-success" style={{marginLeft: '8px'}}>{role}</span>
            </div>
            <button className="btn btn-danger" style={{ width: '100%' }} onClick={logout}>
              <LogOut size={18} /> Salir
            </button>
          </div>
        </aside>
      )}
      <main className="main-content">
        {!sidebarVisible && (
          <button
            className="btn btn-outline"
            style={{ marginBottom: '16px' }}
            title="Mostrar menú"
            onClick={() => setSidebarVisible(true)}
          >
            <PanelLeftOpen size={18} /> Mostrar menú
          </button>
        )}
        <Outlet />
      </main>
      <FloatingStationPanel role={role} />
      <SyncStatus />
      <PrintStatus />
      <SWUpdateNotifier />
    </div>
  );
}