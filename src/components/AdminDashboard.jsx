import { useState, useEffect } from 'react';
import { getOrders } from '../services/restaurantService';
import { TrendingUp, CreditCard, Banknote, RefreshCw, Table, Clock, Package, PieChart, BarChart3 } from 'lucide-react';

const CARD = {
  base: 'card',
  title: { color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '8px', fontWeight: 500 },
  value: { fontSize: '1.75rem', fontWeight: 700, margin: 0 },
  delta: { fontSize: '0.75rem', marginTop: '4px', display: 'block' }
};

export default function AdminDashboard() {
  const [range, setRange] = useState('day');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [data] = await Promise.all([getOrders()]);
        if (!active) return;
        setOrders(data);
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [range]);

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - now.getDay());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const inRange = (iso) => {
    const d = new Date(iso);
    if (range === 'day') return d >= startOfDay;
    if (range === 'week') return d >= startOfWeek;
    if (range === 'month') return d >= startOfMonth;
    return true;
  };

  const filtered = orders.filter(o => inRange(o.createdAt));

  const paidOrders = filtered.filter(o => o.status === 'pagado');
  const totalSales = paidOrders.reduce((s, o) => s + Number(o.total || 0), 0);
  const totalTips = paidOrders.reduce((s, o) => s + Number(o.tip || 0), 0);
  const orderCount = filtered.length;
  const avgTicket = orderCount > 0 ? totalSales / orderCount : 0;

  const statusCounts = { pendiente: 0, en_proceso: 0, finalizado: 0, pagado: 0, cancelado: 0 };
  filtered.forEach(o => { statusCounts[o.status] = (statusCounts[o.status] || 0) + 1; });

  // Ventas últimos 7 días
  const salesMap = {};
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    salesMap[d.toISOString().slice(0, 10)] = 0;
  }
  paidOrders.forEach(o => {
    const key = o.createdAt.slice(0, 10);
    if (Object.prototype.hasOwnProperty.call(salesMap, key)) salesMap[key] += Number(o.total || 0);
  });
  const salesByDay = Object.entries(salesMap);

  // Top productos
  const productMap = {};
  filtered.forEach(o => {
    (o.items || []).forEach(it => {
      const key = it.product?.name || 'Producto';
      if (!productMap[key]) productMap[key] = { name: key, qty: 0, sales: 0 };
      productMap[key].qty += it.quantity || 1;
      productMap[key].sales += Number(it.unitPrice || 0) * (it.quantity || 1);
    });
  });
  const productSales = Object.values(productMap).sort((a, b) => b.sales - a.sales).slice(0, 8);

  // Métodos de pago
  const paymentMap = {};
  paidOrders.forEach(o => {
    const m = o.paymentMethod || 'cash';
    paymentMap[m] = (paymentMap[m] || 0) + Number(o.total || 0);
  });
  const paymentMethods = Object.entries(paymentMap).map(([method, total]) => ({ method, total }));

  const maxSales = Math.max(...salesByDay.map(([, v]) => v), 1);

  const formatMoney = (v) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(v);

  const kpis = [
    { label: 'Ventas del día', value: formatMoney(totalSales), icon: <TrendingUp size={20} color="var(--success)" />, delta: `${paidOrders.length} órdenes pagadas` },
    { label: 'Órdenes totales', value: orderCount, icon: <Package size={20} color="var(--primary)" />, delta: `${statusCounts.pendiente} pendientes` },
    { label: 'Ticket promedio', value: formatMoney(avgTicket), icon: <CreditCard size={20} color="var(--warning)" />, delta: `Propinas: ${formatMoney(totalTips)}` },
    { label: 'Métodos de pago', value: paymentMethods.length, icon: <Banknote size={20} color="var(--text-muted)" />, delta: 'Desglose abajo' },
    { label: 'En cocina/barra', value: statusCounts.en_proceso + statusCounts.finalizado, icon: <Clock size={20} color="var(--warning)" />, delta: 'Preparándose' },
    { label: 'Mesas activas', value: statusCounts.pendiente + statusCounts.en_proceso, icon: <Table size={20} color="var(--text-muted)" />, delta: 'Con orden abierta' },
  ];

  const rangeOptions = [
    { value: 'day', label: 'Hoy' },
    { value: 'week', label: 'Esta semana' },
    { value: 'month', label: 'Este mes' },
  ];

  return (
    <div style={{ padding: '0 24px 24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 600 }}>Dashboard Administrativo</h1>
          <p style={{ color: 'var(--text-muted)', margin: '4px 0 0', fontSize: '0.9rem' }}>
            Resumen de operaciones • {rangeOptions.find(o => o.value === range)?.label}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '6px', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden', background: 'var(--surface)' }}>
          {rangeOptions.map(opt => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setRange(opt.value)}
              style={{
                flex: 1,
                padding: '8px 14px',
                fontSize: '0.8rem',
                border: 'none',
                background: range === opt.value ? 'var(--primary)' : 'transparent',
                color: range === opt.value ? '#fff' : 'var(--text-muted)',
                cursor: 'pointer',
                borderRight: range === opt.value ? 'none' : '1px solid var(--border)',
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '60px' }}>Cargando datos...</div>
      ) : (
        <>
          {/* KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
            {kpis.map((k, i) => (
              <div key={i} className="card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <span style={{ ...CARD.title }}>{k.label}</span>
                  <div style={{ width: '34px', height: '34px', borderRadius: '8px', background: 'rgba(139, 92, 246, 0.15)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {k.icon}
                  </div>
                </div>
                <p style={{ ...CARD.value }}>{k.value}</p>
                <span style={{ ...CARD.delta, color: 'var(--text-muted)' }}>{k.delta}</span>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '24px' }}>
            {/* Ventas últimos 7 días */}
            <div className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-main)' }}>Ventas últimos 7 días</h3>
                <BarChart3 size={16} color="var(--primary)" />
              </div>
              <div style={{ flex: 1, position: 'relative', height: '220px' }}>
                <svg style={{ width: '100%', height: '100%', display: 'block' }}>
                  <defs>
                    <linearGradient id="gradSales" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" />
                      <stop offset="100%" stopColor="var(--primary-hover)" />
                    </linearGradient>
                  </defs>
                  {salesByDay.map(([date, value], i) => {
                    const h = (value / maxSales) * 60;
                    const label = new Date(date).toLocaleDateString('es-MX', { weekday: 'short' });
                    return (
                      <g key={i}>
                        <rect
                          x={i * 48 + 16}
                          y={160 - h}
                          width={28}
                          height={h}
                          fill="url(#gradSales)"
                          rx="4"
                        />
                        <text
                          x={i * 48 + 30}
                          y={178}
                          textAnchor="middle"
                          fill="var(--text-muted)"
                          fontSize="10"
                          fontFamily="var(--font-main)"
                        >
                          {label}
                        </text>
                        {value > 0 && (
                          <text
                            x={i * 48 + 30}
                            y={152 - h}
                            textAnchor="middle"
                            fill="var(--text-main)"
                            fontSize="10"
                            fontFamily="var(--font-main)"
                            fontWeight="600"
                          >
                            ${value.toFixed(0)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Métodos de pago */}
            <div className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-main)' }}>Métodos de pago</h3>
                <PieChart size={16} color="var(--warning)" />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {paymentMethods.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center', margin: 0 }}>Sin pagos registrados</p>
                ) : (
                  paymentMethods.map(({ method, total }, i) => {
                    const pct = totalSales > 0 ? (total / totalSales) * 100 : 0;
                    return (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.85rem' }}>
                        <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{method.charAt(0).toUpperCase() + method.slice(1)}</span>
                        <div style={{ flex: 1, height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '3px', overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${pct}%`, background: pct > 50 ? 'var(--success)' : pct > 25 ? 'var(--warning)' : 'var(--primary)' }} />
                        </div>
                        <span style={{ color: 'var(--text-main)', fontWeight: 600, minWidth: '70px', textAlign: 'right' }}>{formatMoney(total)}</span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Top productos */}
          <div className="card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-main)' }}>Productos más vendidos</h3>
              <RefreshCw size={16} color="var(--text-muted)" style={{ cursor: 'pointer' }} />
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-muted)', fontSize: '0.75rem', borderBottom: '1px solid var(--border)' }}>
                    <th style={{ padding: '10px 0', fontWeight: 600 }}>Producto</th>
                    <th style={{ padding: '10px 0', textAlign: 'right', fontWeight: 600 }}>Cant.</th>
                    <th style={{ padding: '10px 0', textAlign: 'right', fontWeight: 600 }}>Ventas</th>
                  </tr>
                </thead>
                <tbody>
                  {productSales.length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ padding: '20px 0', textAlign: 'center', color: 'var(--text-muted)' }}>Sin ventas registradas</td>
                    </tr>
                  ) : (
                    productSales.map((p, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                        <td style={{ padding: '10px 0', color: 'var(--text-main)' }}>{p.name}</td>
                        <td style={{ padding: '10px 0', textAlign: 'right', color: 'var(--text-muted)' }}>{p.qty}</td>
                        <td style={{ padding: '10px 0', textAlign: 'right', color: 'var(--text-main)', fontWeight: 600 }}>{formatMoney(p.sales)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
