import { useState, useEffect } from 'react';
import { Bell, Clock, Volume2, Save, AlertTriangle } from 'lucide-react';
import { getConfig, setConfig } from '../services/restaurantService';
import { unlockAudio, playPreviewTone } from '../services/stationAlarmStore';

const tones = [
  { value: 'beep', label: 'Beep clásico' },
  { value: 'alert', label: 'Alerta rápida' },
  { value: 'siren', label: 'Sirena' },
  { value: 'chime', label: 'Campanada' },
];

export default function AdminConfig() {
  const [cfg, setCfg] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const num = (key, def) => {
    const v = cfg[key];
    if (v === undefined || v === null) return def;
    if (typeof v === 'object' && v !== null) return Number(v) || def;
    return Number(v) || def;
  };

  const str = (key, def) => {
    const v = cfg[key];
    if (v === undefined || v === null) return def;
    if (typeof v === 'object' && v !== null) return String(v) || def;
    return String(v) || def;
  };

  const bool = (key, def) => {
    const v = cfg[key];
    if (v === undefined || v === null) return def;
    if (typeof v === 'object' && v !== null) return v === true || v === 'true';
    return v === true || v === 'true';
  };

  useEffect(() => {
    (async () => {
      try {
        const data = await getConfig();
        setCfg(data);
      } catch (err) {
        setMsg('No se pudo cargar la configuración: ' + err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    setMsg('');
    try {
      await setConfig('kitchen_pending_minutes', String(num('kitchen_pending_minutes', 10)));
      await setConfig('kitchen_processing_minutes', String(num('kitchen_processing_minutes', 10)));
      await setConfig('bar_pending_minutes', String(num('bar_pending_minutes', 10)));
      await setConfig('bar_processing_minutes', String(num('bar_processing_minutes', 10)));
      await setConfig('audio_enabled', bool('audio_enabled', true));
      await setConfig('audio_volume', Number(num('audio_volume', 1)));
      await setConfig('audio_tone', str('audio_tone', 'beep'));
      setMsg('Configuración guardada.');
    } catch (err) {
      setMsg('Error al guardar: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '40px' }}>Cargando configuración...</div>;

  return (
    <div style={{ maxWidth: '700px', margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
        <Clock size={20} color="var(--primary)" />
        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Configuración de estaciones</h2>
      </div>

      {msg && (
        <div style={{ background: msg.startsWith('Error') ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.15)', border: `1px solid ${msg.startsWith('Error') ? 'var(--danger)' : 'var(--success)'}`, padding: '10px 12px', borderRadius: '8px', color: msg.startsWith('Error') ? '#fca5a5' : '#34d399', fontSize: '0.85rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          {msg.startsWith('Error') ? <AlertTriangle size={16} /> : <Bell size={16} />}
          <span>{msg}</span>
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); save(); }} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <fieldset style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '16px', margin: 0, background: 'rgba(0,0,0,0.2)' }}>
          <legend style={{ color: 'var(--text-muted)', fontSize: '0.8rem', padding: '0 8px' }}>Tiempos de expiración (minutos)</legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Cocina: pendiente</label>
              <input className="input-base" type="number" min="1" defaultValue={num('kitchen_pending_minutes', 10)} onChange={(e) => setCfg({ ...cfg, kitchen_pending_minutes: e.target.value })} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Cocina: en proceso</label>
              <input className="input-base" type="number" min="1" defaultValue={num('kitchen_processing_minutes', 10)} onChange={(e) => setCfg({ ...cfg, kitchen_processing_minutes: e.target.value })} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Barra: pendiente</label>
              <input className="input-base" type="number" min="1" defaultValue={num('bar_pending_minutes', 10)} onChange={(e) => setCfg({ ...cfg, bar_pending_minutes: e.target.value })} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Barra: en proceso</label>
              <input className="input-base" type="number" min="1" defaultValue={num('bar_processing_minutes', 10)} onChange={(e) => setCfg({ ...cfg, bar_processing_minutes: e.target.value })} />
            </div>
          </div>
        </fieldset>

        <fieldset style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '16px', margin: 0, background: 'rgba(0,0,0,0.2)' }}>
          <legend style={{ color: 'var(--text-muted)', fontSize: '0.8rem', padding: '0 8px' }}>Audio de alarma</legend>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <label style={{ fontSize: '0.8rem', cursor: 'pointer', flex: 1 }}>
                <input type="checkbox" checked={bool('audio_enabled', true)} onChange={(e) => setCfg({ ...cfg, audio_enabled: e.target.checked })} style={{ width: '18px', height: '18px', cursor: 'pointer' }} />
                Habilitar sonido de alarma
              </label>
              <Volume2 size={16} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Volumen (0.1 = suave, 1.5 = fuerte)</label>
              <input className="input-base" type="number" min="0.1" max="2" step="0.1" defaultValue={num('audio_volume', 1)} onChange={(e) => setCfg({ ...cfg, audio_volume: e.target.value })} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Tipo de tono</label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {tones.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    className={`btn ${str('audio_tone', 'beep') === t.value ? 'btn-primary' : 'btn-outline'}`}
                    style={{ padding: '6px 12px', fontSize: '0.75rem' }}
                    onClick={() => {
                      unlockAudio();
                      playPreviewTone(t.value, num('audio_volume', 1));
                      setCfg({ ...cfg, audio_tone: t.value });
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </fieldset>

        <button type="submit" className="btn btn-primary" style={{ alignSelf: 'flex-start', padding: '10px 20px', display: 'flex', alignItems: 'center', gap: '6px' }} disabled={saving}>
          <Save size={16} /> {saving ? 'Guardando...' : 'Guardar configuración'}
        </button>
      </form>

      <div style={{ marginTop: '16px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
        Los tiempos se aplican a los módulos de Cocina y Barra. Si un ítem supera el límite sin cambiar de estado, la alarma vuelve a sonar y se marca como expirado.
      </div>
    </div>
  );
}