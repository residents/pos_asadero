import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../services/supabaseClient';

const AuthContext = createContext();

const normalizeRole = (dbRole) => {
  switch (dbRole) {
    case 'Administrador':
      return 'administrativo';
    case 'Mesero':
      return 'mesero';
    case 'Cocinero':
      return 'cocina';
    case 'Barra':
      return 'barra';
    default:
      return null;
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchUserProfile = useCallback(async (authUser) => {
    if (!authUser) return null;
    try {
      const { data, error } = await supabase
        .schema('asadero')
        .from('users')
        .select('id, full_name, employee_code, is_active, role_id, roles:role_id (name)')
        .eq('id', authUser.id)
        .single();

      if (error || !data || !data.is_active) return null;
      const role = normalizeRole(data.roles?.name);
      if (!role) return null;

      return {
        id: data.id,
        email: authUser.email,
        name: data.full_name,
        role,
        code: data.employee_code,
        active: data.is_active
      };
    } catch (err) {
      console.warn('Error al consultar perfil:', err);
      return null;
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    async function initSession() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user && mounted) {
          const profile = await fetchUserProfile(session.user);
          if (mounted) setUser(profile);
        }
      } catch (err) {
        console.error('Error de sesión:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    initSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        const profile = await fetchUserProfile(session.user);
        setUser(profile);
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, [fetchUserProfile]);

  const login = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });
    if (error) throw error;
    if (data?.user) {
      const profile = await fetchUserProfile(data.user);
      if (!profile) {
        await supabase.auth.signOut();
        throw new Error('Usuario sin perfil válido o inactivo.');
      }
      setUser(profile);
      return profile;
    }
    throw new Error('No se pudo iniciar sesión.');
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
