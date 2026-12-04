import { useState, useEffect } from 'react';
import { Image, Save } from 'lucide-react';
import { getCategories, updateCategory, uploadCategoryImage } from '../services/restaurantService';

export default function AdminCategories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', image_url: '' });
  const [newFile, setNewFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    try {
      const data = await getCategories();
      setCategories(data);
      setMsg('');
    } catch (err) {
      setMsg('Error al cargar categorías: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e) => {
    setNewFile(e.target.files?.[0] || null);
  };

  const startEdit = (cat) => {
    setEditingId(cat.id);
    setForm({ name: cat.name, image_url: cat.image_url || '' });
    setNewFile(null);
    setMsg('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm({ name: '', image_url: '' });
    setNewFile(null);
    setMsg('');
  };

  const save = async () => {
    if (!form.name.trim()) { setMsg('Ingresa el nombre'); return; }
    setSaving(true);
    try {
      let imageUrl = form.image_url;
      if (newFile) {
        imageUrl = await uploadCategoryImage(newFile);
      }
      await updateCategory(editingId, { name: form.name.trim(), image_url: imageUrl });
      setMsg('Categoría guardada.');
      setEditingId(null);
      setNewFile(null);
      await load();
    } catch (err) {
      setMsg('Error: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '40px' }}>Cargando...</div>;

  return (
    <div style={{ maxWidth: '700px', margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
        <Image size={20} color="var(--primary)" />
        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Gestión de Categorías</h2>
      </div>

      {msg && (
        <div style={{ background: msg.startsWith('Error') ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.15)', border: `1px solid ${msg.startsWith('Error') ? 'var(--danger)' : 'var(--success)'}`, padding: '10px 12px', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '16px', color: msg.startsWith('Error') ? '#fca5a5' : '#34d399' }}>
          {msg}
        </div>
      )}

      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '20px' }}>
        <thead>
          <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
            <th style={{ padding: '10px', color: 'var(--text-muted)', fontSize: '0.75rem' }}>Categoría</th>
            <th style={{ padding: '10px', color: 'var(--text-muted)', fontSize: '0.75rem' }}>Imagen</th>
            <th style={{ padding: '10px', color: 'var(--text-muted)', fontSize: '0.75rem' }}>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {categories.map(cat => (
            <tr key={cat.id} style={{ borderBottom: '1px solid var(--border)' }}>
              <td style={{ padding: '10px', color: 'var(--text-main)' }}>{cat.name}</td>
              <td style={{ padding: '10px' }}>
                {cat.image_url ? (
                  <img src={cat.image_url} alt={cat.name} style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: '6px' }} />
                ) : (
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Sin imagen</span>
                )}
              </td>
              <td style={{ padding: '10px' }}>
                <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '0.75rem' }} onClick={() => startEdit(cat)}>Editar</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {editingId ? (
        <div className="card" style={{ padding: '20px' }}>
          <h3 style={{ marginTop: 0, fontSize: '1rem' }}>Editar categoría</h3>
          <form onSubmit={(e) => { e.preventDefault(); save(); }} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block', marginBottom: '5px' }}>Nombre</label>
              <input className="input-base" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block', marginBottom: '5px' }}>URL de imagen (o subir archivo)</label>
              <input className="input-base" value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="https://..." />
              <input type="file" accept="image/*" onChange={handleFileChange} style={{ marginTop: '8px', fontSize: '0.75rem' }} />
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={16} /> {saving ? 'Guardando...' : 'Guardar'}
              </button>
              <button type="button" className="btn btn-outline" onClick={cancelEdit}>Cancelar</button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}