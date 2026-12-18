import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminDashboard from '../components/AdminDashboard';
import AdminMenu from '../components/AdminMenu';
import AdminPromotions from '../components/AdminPromotions';
import AdminClients from '../components/AdminClients';
import AdminUsers from '../components/AdminUsers';
import AdminConfig from '../pages/AdminConfig';
import AdminCategories from './AdminCategories';
import AdminOfflineStatus from '../components/AdminOfflineStatus';
import { LayoutDashboard, UtensilsCrossed, Tag, Users, UserCog, Settings, Image, Wifi } from 'lucide-react';

export default function Admin() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'overview';
  const [activeTab, setActiveTab] = useState(initialTab);

  return (
    <div>
      <h1 style={{ marginBottom: '20px' }}>Panel Administrativo</h1>
      
      {/* Navegación por pestañas */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '25px', borderBottom: '1px solid var(--border)', paddingBottom: '15px', overflowX: 'auto' }}>
        <button 
          className={`btn ${activeTab === 'overview' ? 'btn-primary' : 'btn-outline'}`} 
          style={activeTab === 'overview' ? {} : { border: '1px solid transparent' }}
          onClick={() => setActiveTab('overview')}
        >
          <LayoutDashboard size={16} /> Resumen
        </button>
        <button 
          className={`btn ${activeTab === 'menu' ? 'btn-primary' : 'btn-outline'}`} 
          style={activeTab === 'menu' ? {} : { border: '1px solid transparent' }}
          onClick={() => setActiveTab('menu')}
        >
          <UtensilsCrossed size={16} /> Menú
        </button>
        <button 
          className={`btn ${activeTab === 'promotions' ? 'btn-primary' : 'btn-outline'}`} 
          style={activeTab === 'promotions' ? {} : { border: '1px solid transparent' }}
          onClick={() => setActiveTab('promotions')}
        >
          <Tag size={16} /> Promociones
        </button>
        <button 
          className={`btn ${activeTab === 'clients' ? 'btn-primary' : 'btn-outline'}`} 
          style={activeTab === 'clients' ? {} : { border: '1px solid transparent' }}
          onClick={() => setActiveTab('clients')}
        >
          <Users size={16} /> Clientes
        </button>
        <button 
          className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-outline'}`} 
          style={activeTab === 'users' ? {} : { border: '1px solid transparent' }}
          onClick={() => setActiveTab('users')}
        >
          <UserCog size={16} /> Usuarios
        </button>
        <button 
          className={`btn ${activeTab === 'config' ? 'btn-primary' : 'btn-outline'}`} 
          style={activeTab === 'config' ? {} : { border: '1px solid transparent' }}
          onClick={() => setActiveTab('config')}
        >
          <Settings size={16} /> Configuración
        </button>
        <button 
          className={`btn ${activeTab === 'categories' ? 'btn-primary' : 'btn-outline'}`} 
          style={activeTab === 'categories' ? {} : { border: '1px solid transparent' }}
          onClick={() => setActiveTab('categories')}
        >
          <Image size={16} /> Categorías
        </button>
        <button 
          className={`btn ${activeTab === 'offline' ? 'btn-primary' : 'btn-outline'}`} 
          style={activeTab === 'offline' ? {} : { border: '1px solid transparent' }}
          onClick={() => setActiveTab('offline')}
        >
          <Wifi size={16} /> Offline
        </button>
      </div>

      {/* Renderizado condicional */}
      {activeTab === 'overview' && <AdminDashboard />}
      {activeTab === 'menu' && <AdminMenu />}
      {activeTab === 'promotions' && <AdminPromotions />}
      {activeTab === 'clients' && <AdminClients />}
      {activeTab === 'users' && <AdminUsers />}
      {activeTab === 'config' && <AdminConfig />}
      {activeTab === 'categories' && <AdminCategories />}
      {activeTab === 'offline' && <AdminOfflineStatus />}
    </div>
  );
}
