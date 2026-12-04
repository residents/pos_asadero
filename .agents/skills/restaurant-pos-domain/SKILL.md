---
name: restaurant-pos-domain
description: Diseña y modifica los flujos funcionales del POS de restaurante: comandas, mesas, meseros, cocina KDS, barra KDS, productos, categorías, promociones, empleados, clientes y reportes.
---

# Restaurant POS Domain

## Flujos principales
- Mesero: visualizar salón/mesas, abrir cuentas, capturar/editar comanda y enviarla a preparación.
- Cocina: visualizar partidas de platillos y actualizar estados de preparación.
- Barra: visualizar partidas de bebidas y actualizar estados de despacho.
- Administrativo: administrar menú, clientes, personal, promociones, ventas y métricas.

Antes de cambiar un flujo, traza el recorrido UI → servicio → Supabase → Realtime → UI y contempla fallback offline.

## Integridad de comandas
- Mantén consistencia entre `orders` y `order_items`.
- Comprueba reglas de apertura/cierre, mesa ocupada/libre, cancelación y estados antes de implementar.
- Evita duplicar partidas por doble clic, reintentos, reconexión o eventos Realtime repetidos.
- Usa identificadores y operaciones idempotentes cuando el diseño existente lo permita.
- No borres ni sobrescribas una comanda para resolver conflictos sin aprobación.
- Conserva notas, modificadores y términos de cocción asociados a la partida correcta.

## Cocina y barra (KDS)
- Filtra platillos y bebidas según el modelo real y la clasificación `food`/`drink`.
- No inventes estados. Verifica estados existentes, transiciones y responsables.
- Diferencia hora de creación, envío, inicio y finalización si esos datos existen.
- Maneja cambios concurrentes entre dispositivos y eventos atrasados.
- La acción de marcar listo/despachado debe persistir y reflejarse en vistas pertinentes.
- Evita refrescos completos o parpadeos que dificulten el trabajo en pantalla táctil.

## Catálogo
- Respeta categorías, precios unitarios/por orden, modificadores, términos de carne y tipo de producto.
- Valida precios y cantidades tanto en UI como en backend.
- No hardcodees productos reales en componentes; usa el servicio y los datos del proyecto.
- Las promociones deben tener reglas explícitas de vigencia, elegibilidad y acumulación; no inventes reglas comerciales.

## Personal y reportes
- Protege datos de empleados y clientes.
- Verifica permisos por rol y minimiza exposición de información.
- Distingue ventas confirmadas, cancelaciones, descuentos y datos mock en reportes.
- Comprueba zona horaria, intervalos y criterios de agregación antes de calcular métricas.

## Criterios de aceptación
Prueba cada flujo afectado con los roles pertinentes, datos online/offline, errores de red y actualizaciones en tiempo real.
