import { useState } from 'react';

export default function AdminPromotions() {
  const [promotions, setPromotions] = useState([
    { id: 1, name: 'Happy Hour Cervezas', type: '2x1', target: 'bebida', isActive: true },
    { id: 2, name: '10% Desc. en Tacos', type: 'porcentaje', maxDiscount: 10, target: 'Tacos de Asada (3)', isActive: true },
    { id: 3, name: 'Menú Ejecutivo', type: 'fijo', discountAmount: 50, target: 'alimento', isActive: false }
  ]);

  const toggleStatus = (id) => {
    setPromotions(promotions.map(promo => 
      promo.id === id ? { ...promo, isActive: !promo.isActive } : promo
    ));
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <p style={{ color: 'var(--text-muted)', margin: 0 }}>Gestión de descuentos y promociones especiales</p>
        <button className="btn btn-primary">+ Nueva Promoción</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '20px' }}>
        {promotions.map(promo => (
          <div key={promo.id} className="card" style={{ borderLeft: `4px solid ${promo.isActive ? 'var(--success)' : 'var(--text-muted)'}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span className={`badge ${promo.isActive ? 'badge-success' : ''}`} style={!promo.isActive ? {background: 'var(--surface-hover)', color: 'var(--text-muted)'} : {}}>
                {promo.isActive ? 'Activa' : 'Inactiva'}
              </span>
              <span className="badge badge-primary" style={{ background: 'rgba(139, 92, 246, 0.2)', color: 'var(--primary)' }}>
                {promo.type.toUpperCase()}
              </span>
            </div>
            
            <h3 style={{ margin: '15px 0 5px 0' }}>{promo.name}</h3>
            
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '20px', background: 'rgba(0,0,0,0.1)', padding: '10px', borderRadius: '8px' }}>
              <div style={{ marginBottom: '5px' }}>Aplica a: <strong>{promo.target}</strong></div>
              <div>
                Beneficio: 
                <strong style={{ marginLeft: '5px', color: 'var(--text-main)' }}>
                  {promo.type === 'porcentaje' && `${promo.maxDiscount}% de descuento`}
                  {promo.type === 'fijo' && `$${promo.discountAmount} rebajados`}
                  {promo.type === '2x1' && 'Paga 1, lleva 2'}
                </strong>
              </div>
            </div>
            
            <div style={{ display: 'flex', gap: '10px' }}>
              <button className="btn btn-outline" style={{ flex: 1, fontSize: '0.8rem' }}>Editar</button>
              <button className="btn btn-outline" style={{ flex: 1, fontSize: '0.8rem' }} onClick={() => toggleStatus(promo.id)}>
                {promo.isActive ? 'Desactivar' : 'Activar'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
