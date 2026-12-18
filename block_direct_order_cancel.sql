-- Bloquea la cancelación directa de órdenes por usuarios no-admin.
-- Solo la Edge Function cancel-order (service role) puede poner status='cancelado',
-- y esta valida el PIN de administrador en el servidor.

DROP POLICY IF EXISTS waiters_no_direct_cancel ON asadero.orders;
CREATE POLICY waiters_no_direct_cancel ON asadero.orders
AS RESTRICTIVE
FOR UPDATE
TO authenticated
USING (asadero.get_current_user_role() = 'admin' OR status <> 'cancelado')
WITH CHECK (asadero.get_current_user_role() = 'admin' OR status <> 'cancelado');
