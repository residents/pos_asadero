---
name: restaurante-app-context
description: Contexto arquitectónico y operativo del POS Restaurante App del Asadero. Actívala antes de cualquier tarea, cambio, análisis o depuración dentro de este repositorio.
---

# Restaurante App — Contexto obligatorio

## 1. Propósito
Sistema integral POS y de gestión operativa para restaurante/asadero. Centraliza:
- Toma de comandas por meseros.
- Preparación en tiempo real en cocina y barra.
- Administración de catálogo, empleados, promociones y reportes.

Antes de modificar, inspecciona el código real y los documentos del repositorio. Esta Skill es contexto de partida, no sustituye la verificación de implementación.

## 2. Stack declarado
- React 19.2.4: componentes funcionales y Hooks.
- Vite 8.0.4: desarrollo local en `http://localhost:5173`.
- React Router DOM 7.14.1: rutas públicas/protegidas y layouts por rol.
- CSS modular y Lucide React.
- Supabase PostgreSQL, esquema dedicado `asadero`, Auth, Storage y Realtime.
- `@supabase/supabase-js` 2.119.2.
- JavaScript/JSX.

No actualices ni cambies versiones sin analizar compatibilidad y pedir aprobación.

## 3. Estructura de referencia
- `src/assets/`: imágenes, logotipos y SVG.
- `src/components/`: `AdminClients.jsx`, `AdminMenu.jsx`, `AdminOverview.jsx`, `AdminPromotions.jsx`, `AdminStaff.jsx`, `Layout.jsx`, `OrderEditor.jsx`.
- `src/context/AuthContext.jsx`: sesión, normalización de roles y login.
- `src/mocks/data.js`: datos semilla y fallback offline.
- `src/pages/`: `Admin.jsx`, `Barra.jsx`, `Cocina.jsx`, `Login.jsx`, `Mesero.jsx`.
- `src/services/restaurantService.js`: CRUD y acceso a Supabase.
- `src/services/supabaseClient.js`: cliente Supabase y variables de entorno.
- `src/App.jsx`: router y permisos.
- `src/main.jsx`, `src/index.css`, `src/App.css`.
- `supabase_asadero_schema.sql`: DDL, triggers, RLS y funciones.
- `vite.config.js`.

La estructura puede evolucionar. Confirma siempre los archivos presentes antes de crear, mover o renombrar.

## 4. Roles y autorización
- `administrativo`: `/admin`, `/mesero`, `/cocina`, `/barra`.
- `mesero`: `/mesero`.
- `cocina`: `/cocina`.
- `barra`: `/barra`.

El frontend usa `AuthContext.jsx`, `App.jsx` y `<Layout allowedRoles={[...]}>` como controles de interfaz. Nunca los consideres sustituto de autorización en base de datos o backend. Comprueba RLS y funciones privilegiadas.

## 5. Modelo de datos conocido
Esquema PostgreSQL: `asadero`.
- `categories`: categorías de productos.
- `products`: catálogo; precio `single_price` u `order_price`, términos de carne `doneness`, modificadores `options`, tipo `food` o `drink`.
- `tables`: mesas, capacidad y ocupación.
- `orders` y `order_items`: comandas, mesa, mesero, estado y partidas/notas.
- `users` y `roles`: perfiles de empleados vinculados a `auth.users`.

No inventes columnas, tipos, constraints, relaciones, estados ni nombres de políticas. Verifica `supabase_asadero_schema.sql` y el esquema remoto antes de escribir SQL.

## 6. Operación de desarrollo
- Ejecutar localmente con `npm run dev`; puerto por defecto 5173.
- Las operaciones de datos de `restaurantService.js` deben seleccionar explícitamente `.schema('asadero')`.
- Preserva el fallback offline de `src/mocks/data.js`; no elimines mocks como solución a errores de red.
- Mantén una separación clara entre componentes UI, contexto, servicios y datos.
- No introduzcas dependencias nuevas sin justificar su beneficio.

## 7. Procedimiento antes de cada tarea
1. Lee `package.json`, estructura relacionada y código que se modificará.
2. Lee `supabase_asadero_schema.sql` si el cambio afecta datos, permisos, funciones o relaciones.
3. Identifica los roles afectados y los flujos de mesero, cocina, barra y administración.
4. Determina si el cambio debe funcionar online, offline o en ambos modos.
5. Propón plan pequeño con archivos, riesgos y pruebas.
6. Solicita aprobación antes de operaciones destructivas, migraciones, cambios RLS, despliegues o alteraciones de datos.
7. Implementa y prueba; reporta resultados reales, no supuestos.
