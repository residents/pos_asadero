import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Plus, Check } from 'lucide-react';

export default function SearchableSelect({
  label,
  value,
  options = [],
  onChange,
  onCreate,
  placeholder = 'Buscar...',
}) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setCreating(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const filtered = options.filter(o =>
    o.label.toLowerCase().includes(term.toLowerCase())
  );

  const selectedLabel = options.find(o => o.value === value)?.label || value || '';

  const handleSelect = (opt) => {
    onChange(opt.value);
    setOpen(false);
    setTerm('');
    setCreating(false);
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name || !onCreate) return;
    setBusy(true);
    try {
      const created = await onCreate(name);
      onChange(created.value ?? created.id ?? name);
      setOpen(false);
      setCreating(false);
      setNewName('');
      setTerm('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      {label && (
        <label style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{label}</label>
      )}
      <div
        className="input-base"
        onClick={() => setOpen(!open)}
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
      >
        <span style={{ color: selectedLabel ? 'inherit' : 'var(--text-muted)' }}>
          {selectedLabel || placeholder}
        </span>
        <ChevronDown size={16} />
      </div>

      {open && (
        <div
          className="card"
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            marginTop: '4px',
            padding: 0,
            maxHeight: '260px',
            overflowY: 'auto',
            zIndex: 50,
            background: 'var(--surface)',
          }}
        >
          <div style={{ padding: '8px', borderBottom: '1px solid var(--border)' }}>
            <input
              className="input-base"
              autoFocus
              placeholder={placeholder}
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              style={{ fontSize: '0.85rem' }}
              autoComplete="off"
            />
          </div>

          <div>
            {filtered.map(opt => (
              <div
                key={opt.value}
                onClick={() => handleSelect(opt)}
                style={{
                  padding: '8px 12px',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.85rem',
                  background: opt.value === value ? 'rgba(255,255,255,0.08)' : 'transparent',
                }}
              >
                {opt.label}
                {opt.value === value && <Check size={14} />}
              </div>
            ))}
            {filtered.length === 0 && !creating && (
              <div style={{ padding: '8px 12px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Sin coincidencias
              </div>
            )}
          </div>

          {onCreate && (
            <div style={{ borderTop: '1px solid var(--border)' }}>
              {!creating ? (
                <div
                  onClick={() => { setCreating(true); setNewName(term); }}
                  style={{
                    padding: '10px 12px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '0.85rem',
                    color: 'var(--success)',
                  }}
                >
                  <Plus size={14} /> Crear nuevo...
                </div>
              ) : (
                <div style={{ padding: '8px', display: 'flex', gap: '6px' }}>
                  <input
                    className="input-base"
                    autoFocus
                    placeholder="Nombre de la nueva opción"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleCreate(); }}
                    style={{ fontSize: '0.85rem' }}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                    onClick={handleCreate}
                    disabled={busy || !newName.trim()}
                  >
                    {busy ? '...' : 'Agregar'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}