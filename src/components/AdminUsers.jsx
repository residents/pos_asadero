import { useState, useEffect, useMemo } from 'react';
import {
  Plus, Search, RefreshCw, Pencil, Power, Trash2, X, Save,
  ArrowUpDown, ChevronLeft, ChevronRight,
} from 'lucide-react';
import {
  getUsers, getRoles, createUser, updateUser, setUserActive, deleteUser,
} from '../services/restaurantService';

const emptyForm = { email: '', password: '', full_name: '', phone: '', role_id: '', employee_code: '' };

const roleBadgeClass = (role) => {
  switch (role) {
    case 'Administrador': return 'badge-primary';
    case 'Mesero': return 'badge-success';
    case 'Cocinero': return 'badge-warning';
    case 'Barra': return 'badge-primary';
    default: return 'badge-primary';
  }
};

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sort, setSort] = useState({ key: 'full_name', dir: 'asc' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  const [modal, setModal] = useState(undefined);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [u, r] = await Promise.all([getUsers(), getRoles()]);
      setUsers(u);
      setRoles(r);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => { setForm(emptyForm); setError(''); setModal(null); };
  const openEdit = (u) => {
    setForm({ email: u.email, password: '', full_name: u.full_name, phone: u.phone || '', role_id: u.role_id, employee_code: u.employee_code || '' });
    setError('');
    setModal(u);
  };
  const closeModal = () => { setModal(undefined); setError(''); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (modal) {
        await updateUser(modal.id, {
          full_name: form.full_name.trim(),
          phone: form.phone.trim() || null,
          role_id: Number(form.role_id),
          employee_code: form.employee_code.trim() || null,
        });
      } else {
        await createUser({
          email: form.email.trim(),
          password: form.password,
          full_name: form.full_name.trim(),
          phone: form.phone.trim() || null,
          role_id: Number(form.role_id),
          employee_code: form.employee_code.trim() || null,
        });
      }
      closeModal();
      load();
    } catch (err) {
      setError(err.message || 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (u) => {
    setUsers(prev => prev.map(x => x.id === u.id ? { ...x, is_active: !x.is_active } : x));
    try {
      await setUserActive(u.id, !u.is_active);
    } catch (err) {
      console.error(err);
      load();
    }
  };

  const handleDelete = async (u) => {
    if (!window.confirm(`¿Eliminar al usuario ${u.email}? Esta acción no se puede deshacer.`)) return;
    setUsers(prev => prev.filter(x => x.id !== u.id));
    try {
      await deleteUser(u.id);
    } catch (err) {
      console.error(err);
      load();
    }
  };

  const roleName = (id) => roles.find(r => r.id === id)?.name || id;

  const filtered = useMemo(() => {
    const term = search.toLowerCase();
    return users.filter(u => {
      const matchesSearch = (u.email || '').toLowerCase().includes(term) ||
        (u.full_name || '').toLowerCase().includes(term) ||
        (u.phone || '').includes(term) ||
        (u.employee_code || '').toLowerCase().includes(term);
      const matchesRole = roleFilter === 'all' || String(u.role_id) === roleFilter;
      const matchesStatus = statusFilter === 'all' || String(u.is_active) === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    list.sort((a, b) => {
      let va = a[sort.key];
      let vb = b[sort.key];
      if (sort.key === 'role_name') { va = roleName(a.role_id); vb = roleName(b.role_id); }
      if (typeof va === 'boolean' || typeof vb === 'boolean') { va = va ? 1 : 0; vb = vb ? 1 : 0; }
      if (va == null) va = '';
      if (vb == null) vb = '';
      if (va < vb) return sort.dir === 'asc' ? -1 : 1;
      if (va > vb) return sort.dir === 'asc' ? 1 : -1;
      return 0;
    });
    return list;
  }, [filtered, sort, roles]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSort = (key) =>
    setSort(prev => ({ key, dir: prev.key === key && prev.dir === 'asc' ? 'desc' : 'asc' }));

  const SortHead = ({ label, k }) => (
    <th
      onClick={() => toggleSort(k)}
      style={{ padding: '12px 16px', cursor: 'pointer', userSelect: 'none', whiteSpace: 'nowrap' }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
        {label} <ArrowUpDown size={12} style={{ opacity: sort.key === k ? 1 : 0.3 }} />
      </span>
    </th>
  );

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 style={{ fontSize: '1.25rem', margin: 0 }}>Gestión de Usuarios ({users.length})</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>
            Usuarios de Supabase Auth con su información extendida en asadero.users
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="btn btn-outline" onClick={load} title="Recargar">
            <RefreshCw size={16} /> Refrescar
          </button>
          <button className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Nuevo Usuario
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '18px', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            className="input-base"
            placeholder="Buscar por email, nombre, teléfono o código..."
            style={{ paddingLeft: '38px', fontSize: '0.85rem' }}
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            autoComplete="off"
          />
        </div>
        <select className="input-base" style={{ width: 'auto', minWidth: '160px', fontSize: '0.85rem' }} value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}>
          <option value="all">Todos los roles</option>
          {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <select className="input-base" style={{ width: 'auto', minWidth: '140px', fontSize: '0.85rem' }} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
          <option value="all">Todos los estatus</option>
          <option value="true">Activos</option>
          <option value="false">Inactivos</option>
        </select>
      </div>

      {/* Tabla */}
      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '760px' }}>
          <thead>
            <tr style={{ background: 'rgba(255,255,255,0.05)', borderBottom: '1px solid var(--border)' }}>
              <SortHead label="Usuario" k="email" />
              <SortHead label="Teléfono" k="phone" />
              <SortHead label="Nombre" k="full_name" />
              <SortHead label="Rol" k="role_name" />
              <SortHead label="Estatus" k="is_active" />
              <th style={{ padding: '12px 16px', textAlign: 'right' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>Cargando usuarios...</td></tr>
            ) : pageItems.map(u => (
              <tr key={u.id} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ padding: '12px 16px', fontWeight: 600, color: '#fff' }}>{u.email || '—'}</td>
                <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{u.phone || '—'}</td>
                <td style={{ padding: '12px 16px' }}>{u.full_name}</td>
                <td style={{ padding: '12px 16px' }}>
                  <span className={`badge ${roleBadgeClass(roleName(u.role_id))}`}>{roleName(u.role_id)}</span>
                </td>
                <td style={{ padding: '12px 16px' }}>
                  <span className={`badge ${u.is_active ? 'badge-success' : 'badge-danger'}`}>
                    {u.is_active ? 'Activo' : 'Inactivo'}
                  </span>
                </td>
                <td style={{ padding: '12px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <button className="btn btn-outline" style={{ padding: '4px 8px', marginRight: '6px' }} title="Editar usuario" onClick={() => openEdit(u)}>
                    <Pencil size={14} />
                  </button>
                  <button className={`btn ${u.is_active ? 'btn-outline' : 'btn-success'}`} style={{ padding: '4px 8px', marginRight: '6px' }} title={u.is_active ? 'Marcar inactivo' : 'Marcar activo'} onClick={() => toggleActive(u)}>
                    <Power size={14} />
                  </button>
                  <button className="btn btn-danger" style={{ padding: '4px 8px' }} title="Eliminar usuario" onClick={() => handleDelete(u)}>
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
            {!loading && sorted.length === 0 && (
              <tr><td colSpan="6" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>Sin usuarios que coincidan.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Paginado */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', flexWrap: 'wrap', gap: '10px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>Mostrar</span>
          <select className="input-base" style={{ width: 'auto', fontSize: '0.85rem' }} value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
            <option value={12}>12</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
          <span>de {sorted.length} usuarios</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button className="btn btn-outline" style={{ padding: '4px 8px' }} disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
            <ChevronLeft size={14} />
          </button>
          <span>Página {currentPage} de {totalPages}</span>
          <button className="btn btn-outline" style={{ padding: '4px 8px' }} disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {/* Modal Crear/Editar */}
      {modal !== undefined && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '20px' }}>
          <div className="card" style={{ width: '100%', maxWidth: '480px', background: 'var(--surface)', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0 }}>{modal ? 'Editar Usuario' : 'Nuevo Usuario'}</h3>
              <button className="btn btn-outline" style={{ padding: '4px 8px' }} onClick={closeModal}><X size={16} /></button>
            </div>
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {!modal && (
                <>
                  <div>
                    <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Correo (email) *</label>
                    <input className="input-base" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="usuario@asadero.com" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Contraseña * (mín. 6)</label>
                    <input className="input-base" type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••" />
                  </div>
                </>
              )}
              <div>
                <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Nombre completo *</label>
                <input className="input-base" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Ej. Juan Pérez" />
              </div>
              <div>
                <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Teléfono</label>
                <input className="input-base" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Ej. 5512345678" />
              </div>
              <div>
                <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Rol *</label>
                <select className="input-base" required value={form.role_id} onChange={(e) => setForm({ ...form, role_id: e.target.value })}>
                  <option value="">Seleccionar rol</option>
                  {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Código de empleado</label>
                <input className="input-base" value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} placeholder="Ej. EMP-001" />
              </div>

              {error && <p style={{ color: 'var(--danger, #ef4444)', fontSize: '0.85rem', margin: 0 }}>{error}</p>}

              <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={closeModal}>Cancelar</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1.5 }} disabled={saving}>
                  <Save size={16} /> {saving ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}