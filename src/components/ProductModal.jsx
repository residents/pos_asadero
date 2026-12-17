import { useState, useEffect, useRef } from 'react';
import { X, Plus, Trash2, UploadCloud } from 'lucide-react';
import SearchableSelect from './SearchableSelect';
import {
  getCatalogs,
  createCatalog,
  getCategories,
  createCategory,
  createProduct,
  updateProduct,
  normalizeOptionGroups,
  uploadProductImage,
} from '../services/restaurantService';

const emptyForm = {
  name: '',
  description: '',
  short_description: '',
  category: '',
  doneness: '',
  unit: '',
  status: 'Activo',
  type: 'food',
  single_price: '',
  single_qty: '',
  order_price: '',
  order_qty: '',
  image_url: '',
  is_popular: false,
};

export default function ProductModal({ product, onClose, onSaved }) {
  const isEdit = !!product;
  const [form, setForm] = useState(emptyForm);
  const [catalogs, setCatalogs] = useState({ doneness: [], unit: [], status: [] });
  const [categories, setCategories] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [optionGroups, setOptionGroups] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);

  const handleFile = async (file) => {
    if (!file) return;
    if (!file.type?.startsWith('image/')) {
      setError('Selecciona un archivo de imagen.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const url = await uploadProductImage(file);
      set('image_url', url);
    } catch (err) {
      setError(`No se pudo subir la imagen: ${err.message}`);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [doneness, unit, status, cats] = await Promise.all([
          getCatalogs('doneness'),
          getCatalogs('unit'),
          getCatalogs('status'),
          getCategories(),
        ]);
        if (!active) return;
        setCatalogs({ doneness, unit, status });
        setCategories(cats);
      } catch (err) {
        console.error(err);
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (product) {
      setForm({
        name: product.name || '',
        description: product.description || '',
        short_description: product.short_description || '',
        category: product.category || '',
        doneness: product.doneness || '',
        unit: product.unit || '',
        status: product.is_active === false ? 'Inactivo' : 'Activo',
        type: product.type === 'bebida' ? 'drink' : 'food',
        single_price: product.single_price ?? '',
        single_qty: product.single_qty ?? '',
        order_price: product.order_price ?? '',
        order_qty: product.order_qty ?? '',
        image_url: product.image || '',
        is_popular: !!product.isPopular,
      });
      setOptionGroups(normalizeOptionGroups(product.optionGroups || product.availableModifiers));
    } else {
      setForm(emptyForm);
      setOptionGroups([]);
    }
  }, [product]);

  const set = (key, val) => setForm(prev => ({ ...prev, [key]: val }));

  const toOptions = (list) => list.map(c => ({ value: c.name, label: c.name }));

  const handleCreateCatalog = (type) => async (name) => {
    const created = await createCatalog(type, name);
    setCatalogs(prev => ({
      ...prev,
      [type]: [...prev[type], created].sort((a, b) => a.name.localeCompare(b.name)),
    }));
    return { value: created.name };
  };

  const handleCreateCategory = async (name) => {
    const created = await createCategory(name);
    setCategories(prev => [...prev, created]);
    return { value: created.id };
  };

  const addGroup = () =>
    setOptionGroups(prev => [...prev, {
      id: `grp-${Date.now()}`,
      name: 'Nuevo grupo',
      type: 'multiple',
      required: false,
      choices: [],
    }]);

  const updateGroup = (gid, patch) =>
    setOptionGroups(prev => prev.map(g => g.id === gid ? { ...g, ...patch } : g));

  const removeGroup = (gid) =>
    setOptionGroups(prev => prev.filter(g => g.id !== gid));

  const addChoice = (gid) =>
    setOptionGroups(prev => prev.map(g => g.id === gid
      ? { ...g, choices: [...g.choices, { id: `ch-${Date.now()}`, label: '', default: false, priceType: 'none', priceExtra: 0, single_priceExtra: 0, order_priceExtra: 0 }] }
      : g));

  const updateChoice = (gid, cid, patch) =>
    setOptionGroups(prev => prev.map(g => g.id === gid
      ? { ...g, choices: g.choices.map(c => c.id === cid ? { ...c, ...patch } : c) }
      : g));

  const removeChoice = (gid, cid) =>
    setOptionGroups(prev => prev.map(g => g.id === gid
      ? { ...g, choices: g.choices.filter(c => c.id !== cid) }
      : g));

  const setDefaultChoice = (gid, cid) =>
    setOptionGroups(prev => prev.map(g => {
      if (g.id !== gid) return g;
      const choices = g.choices.map(c => {
        if (g.type === 'single') return { ...c, default: c.id === cid };
        return c.id === cid ? { ...c, default: !c.default } : c;
      });
      return { ...g, choices };
    }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description || null,
        short_description: form.short_description || null,
        category_id: form.category || null,
        doneness: form.doneness || null,
        unit: form.unit || 'piece',
        type: form.type,
        single_price: Number(form.single_price) || 0,
        single_qty: form.single_qty !== '' ? Number(form.single_qty) : 1,
        order_price: form.order_price !== '' ? Number(form.order_price) : 0,
        order_qty: form.order_qty !== '' ? Number(form.order_qty) : null,
        image_url: form.image_url || null,
        is_popular: form.is_popular,
        is_active: form.status === 'Activo',
        options: optionGroups,
      };
      if (isEdit) {
        await updateProduct(product.id, payload);
      } else {
        await createProduct(payload);
      }
      onSaved();
    } catch (err) {
      console.error(err);
      setError(err.message || 'Error al guardar el producto');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '20px' }}>
      <div className="card" style={{ width: '100%', maxWidth: '640px', background: 'var(--surface)', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid var(--border)', flex: '0 0 auto' }}>
          <h3 style={{ margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {isEdit ? `Editar producto: ${form.name || ''}` : `Crear producto: ${form.name || ''}`}
          </h3>
          <button type="button" className="btn btn-outline" style={{ padding: '4px 8px' }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div style={{ overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px', flex: 1 }}>
          <div>
            <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Nombre *</label>
            <input className="input-base" required value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Ej. Arrachera 300g" />
          </div>

          <div>
            <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Descripción</label>
            <textarea className="input-base" rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Ingredientes o notas" />
          </div>

          <div>
            <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Descripción corta (para cards)</label>
            <textarea className="input-base" rows={1} value={form.short_description} onChange={(e) => set('short_description', e.target.value)} placeholder="Resumen corto para mostrar en la tarjeta" />
          </div>

          <div>
            <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Imagen del producto</label>
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files?.[0]); }}
              style={{
                border: `2px dashed ${dragOver ? 'var(--primary)' : 'var(--border)'}`,
                borderRadius: '12px',
                padding: '12px',
                display: 'flex',
                gap: '12px',
                alignItems: 'center',
                background: dragOver ? 'rgba(99,102,241,0.08)' : 'transparent',
                transition: 'border-color 0.2s, background 0.2s',
              }}
            >
              {form.image_url ? (
                <img
                  src={form.image_url}
                  alt="Previsualización"
                  style={{ width: '96px', height: '96px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--border)' }}
                />
              ) : (
                <div style={{ width: '96px', height: '96px', borderRadius: '8px', border: '1px dashed var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                  <UploadCloud size={28} />
                </div>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: '0 0 6px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Arrastra y suelta una imagen aquí o
                </p>
                <label className="btn btn-outline" style={{ cursor: uploading ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <UploadCloud size={14} /> {uploading ? 'Subiendo...' : 'Seleccionar archivo'}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    disabled={uploading}
                    onChange={(e) => handleFile(e.target.files?.[0])}
                  />
                </label>
                {form.image_url && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ marginLeft: '8px', padding: '4px 8px' }}
                    onClick={() => set('image_url', '')}
                    disabled={uploading}
                  >
                    <Trash2 size={14} /> Quitar
                  </button>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <SearchableSelect
              label="Categoría *"
              value={form.category}
              options={categories.map(c => ({ value: c.id, label: c.name }))}
              onChange={(v) => set('category', v)}
              onCreate={handleCreateCategory}
              placeholder="Seleccionar categoría"
            />
            <SearchableSelect
              label="Tipo"
              value={form.type}
              options={[{ value: 'food', label: 'Alimento' }, { value: 'drink', label: 'Bebida' }]}
              onChange={(v) => set('type', v)}
            />
            <SearchableSelect
              label="Cocción"
              value={form.doneness}
              options={toOptions(catalogs.doneness)}
              onChange={(v) => set('doneness', v)}
              onCreate={handleCreateCatalog('doneness')}
              placeholder="Seleccionar cocción"
            />
            <SearchableSelect
              label="Unidad"
              value={form.unit}
              options={toOptions(catalogs.unit)}
              onChange={(v) => set('unit', v)}
              onCreate={handleCreateCatalog('unit')}
              placeholder="Seleccionar unidad"
            />
            <SearchableSelect
              label="Estatus"
              value={form.status}
              options={toOptions(catalogs.status)}
              onChange={(v) => set('status', v)}
              onCreate={handleCreateCatalog('status')}
            />
            <div>
              <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Popular</label>
              <div className="input-base" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input type="checkbox" checked={form.is_popular} onChange={(e) => set('is_popular', e.target.checked)} />
                <span style={{ fontSize: '0.85rem' }}>Marcar como popular</span>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Precio individual</label>
              <input className="input-base" type="number" step="0.01" value={form.single_price} onChange={(e) => set('single_price', e.target.value)} placeholder="0.00" />
            </div>
            <div>
              <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Cantidad individual</label>
              <input className="input-base" type="number" step="0.001" value={form.single_qty} onChange={(e) => set('single_qty', e.target.value)} placeholder="1" />
            </div>
            <div>
              <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Precio orden</label>
              <input className="input-base" type="number" step="0.01" value={form.order_price} onChange={(e) => set('order_price', e.target.value)} placeholder="0.00" />
            </div>
            <div>
              <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Cantidad orden</label>
              <input className="input-base" type="number" step="0.001" value={form.order_qty} onChange={(e) => set('order_qty', e.target.value)} placeholder="Ej. 1" />
            </div>
          </div>

          {/* Editor de grupos de opciones/modificadores */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <strong style={{ fontSize: '0.9rem' }}>Opciones / Modificadores</strong>
              <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '0.75rem' }} onClick={addGroup}>
                <Plus size={14} /> Grupo
              </button>
            </div>

            {optionGroups.length === 0 && (
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0 }}>Sin grupos. Agrega uno para definir opciones de selección única o múltiple.</p>
            )}

            {optionGroups.map(group => (
              <div key={group.id} style={{ border: '1px solid var(--border)', borderRadius: '10px', padding: '10px', marginBottom: '10px' }}>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                  <input className="input-base" style={{ flex: 1, fontSize: '0.85rem' }} value={group.name} onChange={(e) => updateGroup(group.id, { name: e.target.value })} placeholder="Nombre del grupo" />
                  <select className="input-base" style={{ width: 'auto', fontSize: '0.8rem' }} value={group.type} onChange={(e) => updateGroup(group.id, { type: e.target.value })}>
                    <option value="single">Única</option>
                    <option value="multiple">Múltiple</option>
                  </select>
                  <button type="button" className="btn btn-danger" style={{ padding: '4px 8px' }} title="Eliminar grupo" onClick={() => removeGroup(group.id)}><Trash2 size={14} /></button>
                </div>

                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                  <input type="checkbox" checked={group.required} onChange={(e) => updateGroup(group.id, { required: e.target.checked })} />
                  Obligatorio
                </label>

                {group.choices.map(choice => (
                  <div key={choice.id} style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '8px', marginBottom: '6px', background: 'rgba(255,255,255,0.02)' }}>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                      <input
                        type={group.type === 'single' ? 'radio' : 'checkbox'}
                        name={`default-${group.id}`}
                        checked={choice.default}
                        onChange={() => setDefaultChoice(group.id, choice.id)}
                        title="Selección por defecto"
                        style={{ accentColor: 'var(--primary)' }}
                      />
                      <input className="input-base" style={{ flex: 1, fontSize: '0.8rem' }} value={choice.label} onChange={(e) => updateChoice(group.id, choice.id, { label: e.target.value })} placeholder="Texto de la opción" />
                      <button type="button" className="btn btn-outline" style={{ padding: '4px 8px' }} title="Eliminar opción" onClick={() => removeChoice(group.id, choice.id)}><X size={14} /></button>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '0.75rem', flexWrap: 'wrap' }}>
                      <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Tipo de ajuste:</label>
                      <select className="input-base" style={{ width: '130px', fontSize: '0.75rem' }} value={choice.priceType || 'none'} onChange={(e) => updateChoice(group.id, choice.id, { priceType: e.target.value })}>
                        <option value="none">Ninguno</option>
                        <option value="fixed">Fijo (+$)</option>
                        <option value="percentage">Porcentaje (+%%)</option>
                        <option value="discount-fixed">Descuento fijo (-$)</option>
                        <option value="discount-percentage">Descuento %%% (-%%)</option>
                      </select>
                      <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Extra Individual:</label>
                      <input className="input-base" type="number" step="0.01" style={{ width: '90px', fontSize: '0.75rem' }} value={choice.single_priceExtra ?? choice.priceExtra ?? 0} onChange={(e) => updateChoice(group.id, choice.id, { single_priceExtra: Number(e.target.value) || 0 })} placeholder="0.00" />
                      <label style={{ fontSize: '0.7rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Extra Orden:</label>
                      <input className="input-base" type="number" step="0.01" style={{ width: '90px', fontSize: '0.75rem' }} value={choice.order_priceExtra ?? choice.priceExtra ?? 0} onChange={(e) => updateChoice(group.id, choice.id, { order_priceExtra: Number(e.target.value) || 0 })} placeholder="0.00" />
                    </div>
                  </div>
                ))}
                <button type="button" className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '0.75rem', marginTop: '4px' }} onClick={() => addChoice(group.id)}>
                  <Plus size={14} /> Opción
                </button>
              </div>
            ))}
          </div>

          {error && <p style={{ color: 'var(--danger, #ef4444)', fontSize: '0.85rem', margin: 0 }}>{error}</p>}
          </div>

          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', display: 'flex', gap: '10px', flex: '0 0 auto' }}>
            <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" style={{ flex: 1.5 }} disabled={saving || uploading}>
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}