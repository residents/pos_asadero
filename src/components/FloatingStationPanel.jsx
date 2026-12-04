import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { PanelRightOpen, X } from 'lucide-react';
import Barra from '../pages/Barra';
import Cocina from '../pages/Cocina';

export default function FloatingStationPanel({ role }) {
  const canUse = role === 'barra' || role === 'administrativo';
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('barra');

  const onBarra = location.pathname === '/barra';
  const onCocina = location.pathname === '/cocina';
  const occluded = role === 'barra' && onBarra;
  const tabs = role === 'administrativo'
    ? ['barra', 'cocina'].filter(t => !(t === 'barra' && onBarra) && !(t === 'cocina' && onCocina))
    : ['barra'];
  const activeTab = occluded || !tabs.length
    ? null
    : (tabs.includes(tab) ? tab : tabs[0]);

  useEffect(() => {
    if (!occluded && tabs.length > 0 && !tabs.includes(tab)) {
      setTab(tabs[0]);
    }
  }, [location.pathname, role, tab, occluded, tabs]);

  useEffect(() => {
    const enabled = canUse && open && !occluded;
    document.body.classList.toggle('station-panel-open', enabled);
    return () => document.body.classList.remove('station-panel-open');
  }, [canUse, open, occluded]);

  if (!canUse || occluded) return null;

  return createPortal(
    <>
      {!open && (
        <button
          className="btn btn-primary"
          style={{
            position: 'fixed',
            right: 0,
            top: '50%',
            transform: 'translateY(-50%)',
            zIndex: 80,
            borderRadius: '12px 0 0 12px',
            padding: '12px 10px',
          }}
          title="Abrir panel flotante"
          onClick={() => setOpen(true)}
        >
          <PanelRightOpen size={20} />
        </button>
      )}

      {open && (
        <aside
          style={{
            position: 'fixed',
            top: 0,
            right: 0,
            bottom: 0,
            width: 'min(440px, 100vw)',
            zIndex: 90,
            background: 'var(--surface)',
            borderLeft: '1px solid var(--border)',
            boxShadow: '-12px 0 30px rgba(0,0,0,0.35)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 12px',
              borderBottom: '1px solid var(--border)',
              background: 'var(--surface)',
              position: 'sticky',
              top: 0,
              zIndex: 2,
            }}
          >
            <button
              className="btn btn-outline"
              style={{ padding: '4px 8px' }}
              title="Cerrar panel"
              onClick={() => setOpen(false)}
            >
              <X size={18} />
            </button>

            {role === 'administrativo' && tabs.length > 1 ? (
              <div style={{ display: 'flex', gap: '6px', flex: 1 }}>
                {tabs.map(t => (
                  <button
                    key={t}
                    className={`btn ${activeTab === t ? 'btn-primary' : 'btn-outline'}`}
                    style={{ padding: '5px 10px', fontSize: '0.8rem' }}
                    onClick={() => setTab(t)}
                  >
                    {t === 'barra' ? 'Barra' : 'Cocina'}
                  </button>
                ))}
              </div>
            ) : (
              <strong style={{ flex: 1 }}>{activeTab === 'barra' ? 'Barra' : 'Cocina'}</strong>
            )}
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '14px' }}>
            {activeTab === 'barra' ? <Barra compact /> : <Cocina compact />}
          </div>
        </aside>
      )}
    </>,
    document.body
  );
}