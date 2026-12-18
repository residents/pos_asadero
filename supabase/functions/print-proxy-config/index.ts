import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const authHeader = req.headers.get('Authorization');
    const apikeyHeader = req.headers.get('apikey');

    // Determinar si hay un usuario autenticado
    let user = null;
    let userRole = '';
    let restaurantId = 'default';

    if (authHeader) {
      const token = authHeader.replace('Bearer ', '');
      const { data: { user: authUser }, error: authError } = await supabaseClient.auth.getUser(token);
      if (!authError && authUser) {
        user = authUser;
        // Obtener perfil del usuario
        const { data: userProfile } = await supabaseClient
          .schema('asadero')
          .from('users')
          .select('id, role_id, restaurant_id')
          .eq('id', authUser.id)
          .single();
        if (userProfile) {
          restaurantId = userProfile.restaurant_id || 'default';
          const { data: roleData } = await supabaseClient
            .schema('asadero')
            .from('roles')
            .select('name')
            .eq('id', userProfile.role_id)
            .single();
          userRole = roleData?.name?.toLowerCase() || '';
        }
      }
    } else if (apikeyHeader) {
      // Sin usuario autenticado, usar anon key: GET permitido con restaurante por defecto
      restaurantId = 'default';
    }

    if (req.method === 'POST') {
      // Registrar print proxy IP (requiere usuario autenticado como admin)
      if (!user || userRole !== 'administrador') {
        return new Response(JSON.stringify({ error: 'Only administrators can register print proxy' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const body = await req.json();
      const { local_ip, local_port = 8080, health_port = 8081, printer_name = 'POS58' } = body;

      if (!local_ip) {
        return new Response(JSON.stringify({ error: 'local_ip is required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Upsert print proxy record
      const { data: proxy, error: upsertError } = await supabaseClient
        .schema('asadero')
        .from('print_proxies')
        .upsert({
          restaurant_id: restaurantId,
          admin_user_id: user.id,
          local_ip,
          local_port,
          health_port,
          printer_name,
          is_active: true,
          last_seen: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, { onConflict: 'restaurant_id, admin_user_id' })
        .select()
        .single();

      if (upsertError) throw upsertError;

      return new Response(JSON.stringify({
        success: true,
        print_proxy: proxy,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (req.method === 'GET') {
      // Obtener configuración de print proxy (permitido para usuarios autenticados o con anon key)
      const url = new URL(req.url);
      const restaurantIdParam = url.searchParams.get('restaurant_id') || restaurantId;

      const { data: proxies, error: proxiesError } = await supabaseClient
        .schema('asadero')
        .from('print_proxies')
        .select('*')
        .eq('restaurant_id', restaurantIdParam)
        .eq('is_active', true)
        .order('last_seen', { ascending: false })
        .limit(1);

      if (proxiesError) throw proxiesError;

      // Obtener asignación de dispositivo
      const deviceId = req.headers.get('x-device-id') || crypto.randomUUID();

      const { data: assignment } = await supabaseClient
        .schema('asadero')
        .from('device_assignments')
        .select('*')
        .eq('device_id', deviceId)
        .eq('restaurant_id', restaurantIdParam)
        .eq('is_active', true)
        .maybeSingle();

      const activeProxy = proxies?.[0];

      return new Response(JSON.stringify({
        success: true,
        print_proxy: activeProxy ? {
          id: activeProxy.id,
          local_ip: activeProxy.local_ip,
          local_port: activeProxy.local_port,
          health_port: activeProxy.health_port,
          printer_name: activeProxy.printer_name,
          last_seen: activeProxy.last_seen,
        } : null,
        device_assignment: assignment ? {
          assigned_proxy_ip: assignment.assigned_proxy_ip,
          assigned_proxy_port: assignment.assigned_proxy_port,
          last_sync: assignment.last_sync,
        } : null,
        device_id: deviceId,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (err) {
    console.error('Edge function error:', err);
    return new Response(JSON.stringify({ error: err.message || 'Internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
