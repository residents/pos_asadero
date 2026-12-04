import { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export default function Dropdown({
  label,
  value,
  options = [],
  groups,
  onChange,
  placeholder = 'Seleccionar...',
  emptyText = 'Sin opciones',
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selected = options.find(o => o.value === value);

  const handleSelect = (opt) => {
    onChange(opt.value);
    setOpen(false);
  };

  // Procesar grupos si se proporcionan, si no usar options plano
  const renderedOptions = useMemo(() => {
    if (groups && groups.length > 0) {
      return groups.flatMap(group => [
        { __header: true, label: group.label },
        ...group.options.map(opt => ({ ...opt, _group: group.label }))
      ]);
    }
    return options;
  }, [options, groups]);

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      {label && (
        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
          {label}
        </label>
      )}
      <div
        className="input-base"
        onClick={() => setOpen(!open)}
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', padding: '8px 12px' }}
      >
        <span style={{ color: selected ? 'inherit' : 'var(--text-muted)' }}>
          {selected ? selected.label : placeholder}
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
            zIndex: 60,
            background: 'var(--surface)',
          }}
        >
          {renderedOptions.length === 0 && (
            <div style={{ padding: '10px 12px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {emptyText}
            </div>
          )}
          {renderedOptions.map((opt, idx) => {
            if (opt.__header) {
              return (
                <div key={`header-${idx}`} style={{ padding: '6px 12px', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', background: 'rgba(0,0,0,0.15)', borderBottom: '1px solid var(--border)' }}>
                  {opt.label}
                </div>
              );
            }
            return (
              <div
                key={opt.value}
                onClick={() => handleSelect(opt)}
                style={{
                  padding: '8px 12px',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.85rem',
                  background: opt.value === value ? 'rgba(255,255,255,0.08)' : 'transparent',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>{opt.label}</span>
                    {opt.badge && (
                      <span className={`badge ${opt.badgeClass || 'badge-primary'}`} style={{ fontSize: '0.65rem' }}>
                        {opt.badge}
                      </span>
                    )}
                  </div>
                  {opt.description && (
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{opt.description}</div>
                  )}
                </div>
                {opt.value === value && <Check size={14} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}