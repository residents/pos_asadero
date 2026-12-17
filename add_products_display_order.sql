-- Migración: orden manual de productos en el menú (drag and drop en Admin)
-- Ejecutar en Supabase Dashboard > SQL Editor (una sola vez).
-- Idempotente: puede ejecutarse varias veces sin duplicar.

ALTER TABLE asadero.products
  ADD COLUMN IF NOT EXISTS display_order INT NOT NULL DEFAULT 0;

-- Valor inicial: conserva el orden alfabético actual dentro de cada categoría.
-- Solo rellena productos que aún tienen display_order = 0 (no sobrescribe
-- un orden manual ya guardado si se vuelve a ejecutar).
WITH ranked AS (
  SELECT
    id,
    (ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY name ASC)) * 10 AS new_order
  FROM asadero.products
)
UPDATE asadero.products p
SET display_order = r.new_order
FROM ranked r
WHERE p.id = r.id
  AND p.display_order = 0;

CREATE INDEX IF NOT EXISTS idx_asadero_products_category_display_order
  ON asadero.products (category_id, display_order);
