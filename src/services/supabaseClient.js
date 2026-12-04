import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const SUPABASE_SCHEMA = import.meta.env.VITE_SUPABASE_SCHEMA || 'asadero';

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Faltan variables de entorno: VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY son obligatorias.');
}

// Cliente principal apuntando por defecto al esquema 'asadero'
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  db: {
    schema: SUPABASE_SCHEMA
  },
  auth: {
    persistSession: true,
    autoRefreshToken: true
  }
});

// Manejar errores de auth y redirigir al login cuando la sesión expira o falla el refresh
supabase.auth.onAuthStateChange((event, session) => {
  console.log('[Supabase] Auth state change:', event, session ? 'usuario autenticado' : 'sin sesión');
  
  if (event === 'SIGNED_OUT' || event === 'TOKEN_REFRESH_FAILED' || event === 'USER_DELETED') {
    console.warn('[Supabase] Sesión inválida, redirigiendo a login');
    // Redirigir al login limpiando cualquier estado residual
    if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }
});

// Interceptar errores de red de auth para redirigir al login
const originalFetch = window.fetch;
window.fetch = async (...args) => {
  const [url, options] = args;
  const isAuthRefresh = typeof url === 'string' && url.includes('/auth/v1/token?grant_type=refresh_token');
  
  try {
    const response = await originalFetch(...args);
    
    if (isAuthRefresh && !response.ok) {
      console.warn('[Supabase] Falló refresh de token, redirigiendo a login');
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    
    return response;
  } catch (err) {
    if (isAuthRefresh) {
      console.error('[Supabase] Error de red en refresh de token:', err.message);
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    throw err;
  }
};
