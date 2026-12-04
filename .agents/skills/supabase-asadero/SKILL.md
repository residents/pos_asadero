---
name: supabase-asadero
description: Trabaja con Supabase PostgreSQL del Restaurante App, esquema asadero, supabase-js, Auth, Storage, Realtime, RLS, RBAC y restaurantService.js. Actívala para tareas de datos, sincronización o backend.
---

# Supabase para Restaurante App

## Cliente y esquema
- Revisa `src/services/supabaseClient.js` antes de crear otro cliente.
- Revisa `src/services/restaurantService.js` para respetar el patrón de acceso existente.
- Las consultas del negocio deben usar explícitamente `.schema('asadero')`.
- Confirma que `asadero` esté incluido en los schemas expuestos por la API de Supabase y que los permisos sean correctos. No cambies esa configuración sin aprobación.
- Usa la versión instalada `@supabase/supabase-js` 2.119.2; verifica APIs contra esa versión.

## Datos y modelo
Entidades conocidas: `categories`, `products`, `tables`, `orders`, `order_items`, `users`, `roles`.
Verifica el DDL real antes de escribir consultas. No inventes campos ni relaciones.
- `products`: considera `single_price`/`order_price`, `doneness`, `options` y tipo `food`/`drink` según el esquema real.
- `orders`/`order_items`: preserva integridad de comanda, mesa, mesero, estados y notas.
- No asumas estados permitidos; consulta constraints, enums y lógica existente.

## Auth y RBAC
- Mantén integración con `AuthContext.jsx` y el vínculo entre `auth.users`, `asadero.users` y `asadero.roles` tal como esté implementado.
- No asumas que un rol declarado en frontend equivale a permiso seguro.
- Aplica RLS con mínimo privilegio y prueba accesos por rol.
- Revisa cuidadosamente funciones `SECURITY DEFINER`, search_path y grants.
- No expongas `service_role` o secretos en el cliente.

## Realtime
- Identifica canales, tablas, eventos y filtros ya usados antes de crear suscripciones.
- Limpia canales al desmontar componentes.
- Diseña la UI para eventos duplicados, retrasados, fuera de orden y reconexiones.
- No trates Realtime como sustituto de persistencia: confirma escrituras y recupera estado desde la base de datos.

## Fallback offline
- Preserva `src/mocks/data.js` y el comportamiento de `restaurantService.js`.
- Distingue explícitamente datos mock de datos confirmados por Supabase.
- Evita reportar una escritura como exitosa si solo se modificó estado local.
- Define qué operaciones se pueden encolar/reintentar; no sincronices automáticamente cambios potencialmente duplicados sin idempotencia.

## Storage
- Verifica buckets y políticas reales antes de subir o borrar archivos.
- Usa URLs públicas solo para recursos que realmente deban ser públicos.
- No expongas secretos ni datos privados mediante URLs sin control de acceso.

## MCP y cambios remotos
- Inspección de tablas, políticas, migraciones, advisors y logs: lectura permitida.
- Antes de cualquier escritura remota, presenta SQL/acción, objetos afectados, impacto, riesgo y rollback; solicita aprobación explícita.
- La aprobación para una operación no autoriza operaciones adicionales.
- No ejecutes migraciones, DDL, DML, cambios RLS, funciones, despliegues o borrados sin autorización específica.
- No ejecutes cambios destructivos en producción. Solicita entorno dev/staging o plan de respaldo y aprobación expresa.
- Si Antigravity no solicita confirmación manual, detente y advierte que la Skill no aplica un bloqueo técnico.
