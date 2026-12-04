import { useState } from 'react';
import { staffData } from '../mocks/data';
import { UserCheck, Shield, UserX, Plus } from 'lucide-react';

export default function AdminStaff() {
  const [staff, setStaff] = useState(staffData);

  const toggleActive = (id) => {
    setStaff(staff.map(member => 
      member.id === id ? { ...member, active: !member.active } : member
    ));
  };

  const getRoleBadge = (role) => {
    switch(role) {
      case 'administrativo': return <span className="badge badge-primary">Admin</span>;
      case 'mesero': return <span className="badge badge-success">Mesero</span>;
      case 'cocina': return <span className="badge badge-warning">Cocina</span>;
      case 'barra': return <span className="badge" style={{ background: 'rgba(56, 189, 248, 0.2)', color: '#38bdf8' }}>Barra</span>;
      default: return null;
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 style={{ fontSize: '1.25rem', margin: 0 }}>Gestión de Personal & Roles</h2>
           <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>Solo los usuarios con rol 'Mesero' activo aparecen asignables en órdenes</p>
        </div>
        <button className="btn btn-primary">
          <Plus size={16} /> Alta de Personal
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
        {staff.map(member => (
          <div key={member.id} className="card" style={{ opacity: member.active ? 1 : 0.6, borderLeft: `4px solid ${member.active ? 'var(--primary)' : 'var(--border)'}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>{member.code}</span>
              {getRoleBadge(member.role)}
            </div>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.1rem' }}>{member.name}</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Estado: <strong style={{ color: member.active ? 'var(--success)' : 'var(--danger)' }}>{member.active ? 'Activo en turno' : 'Inactivo'}</strong>
            </p>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button 
                className={`btn ${member.active ? 'btn-outline' : 'btn-success'}`} 
                style={{ flex: 1, padding: '6px 10px', fontSize: '0.8rem' }}
                onClick={() => toggleActive(member.id)}
              >
                {member.active ? 'Desactivar' : 'Activar Turno'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
