-- ==============================================================================
-- MIGRACIÓN: Tablas para impresión remota y dispositivos
-- Ejecutar en Supabase SQL Editor o via supabase CLI
-- ==============================================================================

-- 1. TABLA: PRINT_PROXIES
CREATE TABLE IF NOT EXISTS asadero.print_proxies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    restaurant_id TEXT NOT NULL,
    admin_user_id UUID REFERENCES asadero.users(id) ON DELETE CASCADE,
    local_ip TEXT NOT NULL,
    local_port INT DEFAULT 8080,
    health_port INT DEFAULT 8081,
    printer_name TEXT DEFAULT 'POS58',
    is_active BOOLEAN DEFAULT TRUE,
    last_seen TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_print_proxies_restaurant ON asadero.print_proxies(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_print_proxies_active ON asadero.print_proxies(is_active);

-- 2. TABLA: DEVICE_ASSIGNMENTS
CREATE TABLE IF NOT EXISTS asadero.device_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id TEXT NOT NULL,
    user_id UUID REFERENCES asadero.users(id) ON DELETE SET NULL,
    restaurant_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'mesero',
    assigned_proxy_ip TEXT,
    assigned_proxy_port INT DEFAULT 8080,
    last_sync TIMESTAMPTZ DEFAULT NOW(),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(device_id, restaurant_id)
);

CREATE INDEX IF NOT EXISTS idx_device_assignments_device ON asadero.device_assignments(device_id);
CREATE INDEX IF NOT EXISTS idx_device_assignments_user ON asadero.device_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_device_assignments_restaurant ON asadero.device_assignments(restaurant_id);

-- 3. RLS para print_proxies
ALTER TABLE asadero.print_proxies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_all_print_proxies ON asadero.print_proxies;
CREATE POLICY admin_all_print_proxies ON asadero.print_proxies
FOR ALL TO authenticated
USING (asadero.get_current_user_role() = 'admin')
WITH CHECK (asadero.get_current_user_role() = 'admin');

DROP POLICY IF EXISTS staff_read_print_proxies ON asadero.print_proxies;
CREATE POLICY staff_read_print_proxies ON asadero.print_proxies
FOR SELECT TO authenticated
USING (is_active = TRUE);

-- 4. RLS para device_assignments
ALTER TABLE asadero.device_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_all_device_assignments ON asadero.device_assignments;
CREATE POLICY admin_all_device_assignments ON asadero.device_assignments
FOR ALL TO authenticated
USING (asadero.get_current_user_role() = 'admin')
WITH CHECK (asadero.get_current_user_role() = 'admin');

DROP POLICY IF EXISTS staff_read_own_device_assignment ON asadero.device_assignments;
CREATE POLICY staff_read_own_device_assignment ON asadero.device_assignments
FOR SELECT TO authenticated
USING (
    is_active = TRUE
    AND (user_id = auth.uid() OR asadero.get_current_user_role() = 'admin')
);

DROP POLICY IF EXISTS staff_insert_own_device_assignment ON asadero.device_assignments;
CREATE POLICY staff_insert_own_device_assignment ON asadero.device_assignments
FOR INSERT TO authenticated
WITH CHECK (
    user_id = auth.uid()
    OR asadero.get_current_user_role() = 'admin'
);

DROP POLICY IF EXISTS staff_update_own_device_assignment ON asadero.device_assignments;
CREATE POLICY staff_update_own_device_assignment ON asadero.device_assignments
FOR UPDATE TO authenticated
USING (
    user_id = auth.uid()
    OR asadero.get_current_user_role() = 'admin'
)
WITH CHECK (
    user_id = auth.uid()
    OR asadero.get_current_user_role() = 'admin'
);

-- 5. Agregar restaurant_id a asadero.users si no existe (para agrupación por restaurante)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'asadero' AND table_name = 'users' AND column_name = 'restaurant_id'
    ) THEN
        ALTER TABLE asadero.users ADD COLUMN restaurant_id TEXT DEFAULT 'default';
    END IF;
END $$;

-- 6. Agregar device_id a dispositivos para identificación única (se genera en el cliente)
-- Se crea una tabla auxiliar para mapear device_id -> user en el lado del cliente (IndexedDB)
