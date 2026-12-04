export const menuOptions = [
  { 
    id: 1, 
    name: 'Hamburguesa Clásica', 
    type: 'alimento', 
    category: 'alimentos', 
    price: 120, 
    isPopular: true,
    image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80',
    availableModifiers: [
      { id: 'm1', label: 'Con Cebolla', defaultSelected: true },
      { id: 'm2', label: 'Con Jitomate', defaultSelected: true },
      { id: 'm3', label: 'Con Lechuga', defaultSelected: true },
      { id: 'm4', label: 'Extra Queso', defaultSelected: false },
      { id: 'm5', label: 'Con Guacamole', defaultSelected: false },
      { id: 'm6', label: 'Papas a la Francesa', defaultSelected: true }
    ]
  },
  { 
    id: 2, 
    name: 'Pizza Margarita', 
    type: 'alimento', 
    category: 'alimentos', 
    price: 180, 
    isPopular: true,
    image: 'https://images.unsplash.com/photo-1604382354936-07c5d9983bd3?auto=format&fit=crop&w=600&q=80',
    availableModifiers: [
      { id: 'p1', label: 'Albahaca fresca', defaultSelected: true },
      { id: 'p2', label: 'Masa delgada', defaultSelected: true },
      { id: 'p3', label: 'Extra Queso Mozzarella', defaultSelected: false },
      { id: 'p4', label: 'Orilla de Queso', defaultSelected: false }
    ]
  },
  { 
    id: 3, 
    name: 'Ensalada César', 
    type: 'alimento', 
    category: 'entradas', 
    price: 90, 
    isPopular: false,
    image: 'https://images.unsplash.com/photo-1546793665-c74683f339c1?auto=format&fit=crop&w=600&q=80',
    availableModifiers: [
      { id: 'e1', label: 'Aderezo aparte', defaultSelected: false },
      { id: 'e2', label: 'Con Crutones', defaultSelected: true },
      { id: 'e3', label: 'Queso Parmesano', defaultSelected: true },
      { id: 'e4', label: 'Pollo a la plancha', defaultSelected: false }
    ]
  },
  { 
    id: 4, 
    name: 'Tacos de Asada (3)', 
    type: 'alimento', 
    category: 'alimentos', 
    price: 110, 
    isPopular: true,
    image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=600&q=80',
    availableModifiers: [
      { id: 't1', label: 'Con Cebolla', defaultSelected: true },
      { id: 't2', label: 'Con Cilantro', defaultSelected: true },
      { id: 't3', label: 'Salsa Aparte', defaultSelected: false },
      { id: 't4', label: 'Tortilla de Maíz', defaultSelected: true },
      { id: 't5', label: 'Tortilla de Harina', defaultSelected: false }
    ]
  },
  { 
    id: 5, 
    name: 'Refresco Cola', 
    type: 'bebida', 
    category: 'bebidas', 
    price: 35, 
    isPopular: true,
    image: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=600&q=80',
    availableModifiers: [
      { id: 'b1', label: 'Con Hielo', defaultSelected: true },
      { id: 'b2', label: 'Sin Hielo', defaultSelected: false },
      { id: 'b3', label: 'Rodaja de Limón', defaultSelected: false },
      { id: 'b4', label: 'Vaso de Vidrio', defaultSelected: true }
    ]
  },
  { 
    id: 6, 
    name: 'Cerveza Artesanal', 
    type: 'bebida', 
    category: 'bebidas', 
    price: 75, 
    isPopular: true,
    image: 'https://images.unsplash.com/photo-1608270191992-a7d18728b97c?auto=format&fit=crop&w=600&q=80',
    availableModifiers: [
      { id: 'c1', label: 'Bien Fría', defaultSelected: true },
      { id: 'c2', label: 'Vaso Escarchado', defaultSelected: false },
      { id: 'c3', label: 'Con Sal y Limón', defaultSelected: false }
    ]
  },
  { 
    id: 7, 
    name: 'Limonada Mineral', 
    type: 'bebida', 
    category: 'bebidas', 
    price: 40, 
    isPopular: false,
    image: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80',
    availableModifiers: [
      { id: 'l1', label: 'Agua Mineral', defaultSelected: true },
      { id: 'l2', label: 'Con Hielo', defaultSelected: true },
      { id: 'l3', label: 'Poco Dulce', defaultSelected: false },
      { id: 'l4', label: 'Escarchada con Sal', defaultSelected: false }
    ]
  },
  { 
    id: 8, 
    name: 'Café Americano', 
    type: 'bebida', 
    category: 'bebidas', 
    price: 30, 
    isPopular: false,
    image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=600&q=80',
    availableModifiers: [
      { id: 'k1', label: 'Con Leche', defaultSelected: false },
      { id: 'k2', label: 'Descafeinado', defaultSelected: false },
      { id: 'k3', label: 'Azúcar / Splenda aparte', defaultSelected: true }
    ]
  },
  { 
    id: 9, 
    name: 'Pastel de Chocolate', 
    type: 'alimento', 
    category: 'postres', 
    price: 65, 
    isPopular: true,
    image: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=600&q=80',
    availableModifiers: [
      { id: 'pc1', label: 'Calentado 15 seg', defaultSelected: true },
      { id: 'pc2', label: 'Bola de Helado Vainilla', defaultSelected: false },
      { id: 'pc3', label: 'Jarabe de Chocolate', defaultSelected: true }
    ]
  },
  { 
    id: 10, 
    name: 'Alitas BBQ (6)', 
    type: 'alimento', 
    category: 'entradas', 
    price: 95, 
    isPopular: true,
    image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?auto=format&fit=crop&w=600&q=80',
    availableModifiers: [
      { id: 'w1', label: 'Salsa BBQ Dulce', defaultSelected: true },
      { id: 'w2', label: 'Salsa BBQ Picante', defaultSelected: false },
      { id: 'w3', label: 'Con Aderezo Ranch', defaultSelected: true },
      { id: 'w4', label: 'Con Bastones de Apio y Zanahoria', defaultSelected: true }
    ]
  },
];

export const initialClients = [
  { id: 1, name: 'Juan Pérez', phone: '5512345678', points: 150, visits: 12 },
  { id: 2, name: 'María Gómez', phone: '5598765432', points: 80, visits: 5 },
  { id: 3, name: 'Carlos Slim', phone: '5544332211', points: 300, visits: 24 },
  { id: 4, name: 'Ana Torres', phone: '5588776655', points: 45, visits: 3 },
];

export const categoriesData = [
  { 
    id: 'alimentos', 
    name: 'Alimentos', 
    icon: 'Utensils', 
    count: 4,
    image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80'
  },
  { 
    id: 'bebidas', 
    name: 'Bebidas', 
    icon: 'Wine', 
    count: 4,
    image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=600&q=80'
  },
  { 
    id: 'postres', 
    name: 'Postres', 
    icon: 'Cake', 
    count: 2,
    image: 'https://images.unsplash.com/photo-1587314168485-3236d6710814?auto=format&fit=crop&w=600&q=80'
  },
  { 
    id: 'entradas', 
    name: 'Entradas & Botanas', 
    icon: 'Flame', 
    count: 2,
    image: 'https://images.unsplash.com/photo-1541592106381-b31e9677c0e5?auto=format&fit=crop&w=600&q=80'
  },
];

export const staffData = [
  { id: 1, name: 'Mesero de Prueba', role: 'mesero', code: 'MES-01', active: true },
  { id: 2, name: 'Pedro Sánchez', role: 'mesero', code: 'M-101', active: true },
  { id: 3, name: 'Laura Martínez', role: 'mesero', code: 'M-102', active: true },
  { id: 4, name: 'Cocina de Prueba', role: 'cocina', code: 'COC-01', active: true },
  { id: 5, name: 'Barra de Prueba', role: 'barra', code: 'BAR-01', active: true },
  { id: 6, name: 'Administrador General', role: 'administrativo', code: 'ADM-01', active: true },
];

export const initialOrders = [
  {
    id: 101,
    table: 'Mesa 4',
    client: 'Juan Pérez',
    clientPhone: '5512345678',
    waiterId: 1,
    waiterName: 'Mesero de Prueba',
    status: 'pendiente',
    items: [
      { 
        id: '101-1', 
        product: menuOptions[0], 
        quantity: 1, 
        selectedModifiers: ['Con Jitomate', 'Con Lechuga', 'Papas a la Francesa'],
        notes: 'Sin cebolla, carne bien cocida', 
        status: 'pendiente' 
      },
      { 
        id: '101-2', 
        product: menuOptions[4], 
        quantity: 2, 
        selectedModifiers: ['Con Hielo', 'Vaso de Vidrio'],
        notes: 'Bien frío', 
        status: 'pendiente' 
      }
    ]
  },
  {
    id: 102,
    table: 'Mesa 2',
    client: 'Cliente Anónimo',
    clientPhone: '',
    waiterId: 1,
    waiterName: 'Mesero de Prueba',
    status: 'en_proceso',
    items: [
      { 
        id: '102-1', 
        product: menuOptions[1], 
        quantity: 1, 
        selectedModifiers: ['Albahaca fresca', 'Masa delgada', 'Extra Queso Mozzarella'],
        notes: 'Bien dorada de la orilla', 
        status: 'en_proceso' 
      },
      { 
        id: '102-2', 
        product: menuOptions[5], 
        quantity: 2, 
        selectedModifiers: ['Bien Fría', 'Vaso Escarchado'],
        notes: '', 
        status: 'finalizado' 
      }
    ]
  }
];
