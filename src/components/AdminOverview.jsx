export default function AdminOverview() {
  return (
    <div>
      <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>Resumen general del restaurante</p>
      
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px', marginBottom: '30px' }}>
        <div className="card">
          <h3 style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Ventas de Hoy</h3>
          <p style={{ fontSize: '1.8rem', fontWeight: 600, color: 'var(--success)' }}>$4,520</p>
        </div>
        <div className="card">
           <h3 style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Mesas Activas</h3>
           <p style={{ fontSize: '1.8rem', fontWeight: 600, color: 'var(--primary)' }}>4 / 12</p>
        </div>
        <div className="card">
           <h3 style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Órdenes Pendientes</h3>
           <p style={{ fontSize: '1.8rem', fontWeight: 600, color: 'var(--warning)' }}>7</p>
        </div>
      </div>
    </div>
  );
}
