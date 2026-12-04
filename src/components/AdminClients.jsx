import { useState, useEffect } from 'react';
import { getClients, createClient } from '../services/restaurantService';
import { Search, UserPlus, Phone, Award, Calendar } from 'lucide-react';

export default function AdminClients() {
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [newClient, setNewClient] = useState({ name: '', phone: '' });
  const [saving, setSaving] = useState(false);

  const loadClients = async () => {
    setLoading(true);
    try {
      const data = await getClients();
      setClients(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadClients(); }, []);

  const filteredClients = clients.filter(c =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (c.phone || '').includes(searchTerm)
  );

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newClient.name.trim()) return;
    setSaving(true);
    try {
      const created = await createClient(newClient.name.trim(), newClient.phone.trim());
      setClients(prev => [created, ...prev]);
      setNewClient({ name: '', phone: '' });
      setShowModal(false);
    } catch (err) {
      console.error(err);
      alert('No se pudo registrar el cliente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 style={{ fontSize: '1.25rem', margin: 0 }}>Cartera de Clientes</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>Historial para promociones, cupones y fidelización</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          <UserPlus size={16} /> Nuevo Cliente
        </button>
      </div>

      <div style={{ marginBottom: '20px', position: 'relative', maxWidth: '400px' }}>
        <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
        <input 
          className="input-base" 
          placeholder="Buscar por nombre o teléfono..." 
          style={{ paddingLeft: '40px' }}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          autoComplete="off"
        />
      </div>

      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'rgba(255,255,255,0.05)', borderBottom: '1px solid var(--border)' }}>
              <th style={{ padding: '14px' }}>Cliente</th>
              <th style={{ padding: '14px' }}>Teléfono</th>
              <th style={{ padding: '14px' }}>Puntos / Recompensas</th>
              <th style={{ padding: '14px' }}>Última Visita</th>
              <th style={{ padding: '14px' }}>Visitas</th>
              <th style={{ padding: '14px', textAlign: 'right' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>Cargando clientes...</td></tr>
            ) : filteredClients.map(client => (
              <tr key={client.id} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ padding: '14px', fontWeight: 600 }}>{client.name}</td>
                <td style={{ padding: '14px', color: 'var(--text-muted)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Phone size={14} /> {client.phone || 'N/A'}
                  </span>
                </td>
                <td style={{ padding: '14px' }}>
                  <span className="badge badge-primary" style={{ background: 'rgba(139, 92, 246, 0.2)', color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Award size={12} /> {client.points} pts
                  </span>
                </td>
                <td style={{ padding: '14px', color: 'var(--text-muted)' }}>
                  {client.lastVisit ? new Date(client.lastVisit).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                </td>
                <td style={{ padding: '14px' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)' }}>
                    <Calendar size={14} /> {client.visits} pedidos
                  </span>
                </td>
                <td style={{ padding: '14px', textAlign: 'right' }}>
                  <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '0.8rem' }}>Ver Historial</button>
                </td>
              </tr>
            ))}
            {!loading && filteredClients.length === 0 && (
              <tr>
                <td colSpan="6" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No se encontraron clientes registrados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div className="card" style={{ width: '100%', maxWidth: '420px', background: 'var(--surface)' }}>
            <h3>Registrar Cliente</h3>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div>
                <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Nombre Completo *</label>
                <input 
                  className="input-base" 
                  required 
                  value={newClient.name} 
                  onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} 
                  placeholder="Ej. Roberto Gómez" 
                />
              </div>
              <div>
                <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Número de Teléfono</label>
                <input 
                  className="input-base" 
                  value={newClient.phone} 
                  onChange={(e) => setNewClient({ ...newClient, phone: e.target.value })} 
                  placeholder="Ej. 5512345678" 
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={() => setShowModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
