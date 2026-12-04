import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Layout from './components/Layout';
import Admin from './pages/Admin';
import Mesero from './pages/Mesero';
import Cocina from './pages/Cocina';
import Barra from './pages/Barra';
import { useAuth } from './context/AuthContext';

function RequireRole({ roles, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'administrativo' && !roles.includes(user.role)) {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center', width: '100vw' }}>
        <div className="card" style={{ textAlign: 'center' }}>
          <h2>Acceso Denegado</h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>No tienes permisos para ver este módulo.</p>
          <button className="btn btn-primary" onClick={() => window.history.back()}>Regresar</button>
        </div>
      </div>
    );
  }
  return children;
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />

      <Route element={<Layout />}>
        <Route
          path="/admin"
          element={<RequireRole roles={['administrativo']}><Admin /></RequireRole>}
        />
        <Route
          path="/mesero"
          element={<RequireRole roles={['mesero', 'barra']}><Mesero /></RequireRole>}
        />
        <Route
          path="/cocina"
          element={<RequireRole roles={['cocina']}><Cocina /></RequireRole>}
        />
        <Route
          path="/barra"
          element={<RequireRole roles={['barra']}><Barra /></RequireRole>}
        />
      </Route>
    </Routes>
  );
}

export default App;