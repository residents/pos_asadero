# AGENTS.md — Estándares y reglas del proyecto Restaurante App

## 1. Alertas — SweetAlert2 OBLIGATORIO

**Nunca usar `window.alert`, `confirm` o `prompt` nativos del navegador.**

Todas las alertas, confirmaciones y notificaciones al usuario deben usar **SweetAlert2** (`Swal`):

```jsx
import Swal from 'sweetalert2';

// Éxito
Swal.fire({
  title: 'Éxito',
  text: 'La operación se completó correctamente.',
  icon: 'success',
  confirmButtonText: 'Entendido',
});

// Error
Swal.fire({
  title: 'Error',
  text: 'No se pudo completar la operación.',
  icon: 'error',
  confirmButtonText: 'Entendido',
});

// Advertencia
Swal.fire({
  title: 'Atención',
  text: 'Mensaje de advertencia.',
  icon: 'warning',
  confirmButtonText: 'Entendido',
});

// Información
Swal.fire({
  title: 'Información',
  text: 'Mensaje informativo.',
  icon: 'info',
  confirmButtonText: 'Entendido',
});

// Pregunta (confirmación)
const result = await Swal.fire({
  title: '¿Estás seguro?',
  text: 'Esta acción no se puede deshacer.',
  icon: 'question',
  showCancelButton: true,
  confirmButtonText: 'Sí, continuar',
  cancelButtonText: 'Cancelar',
});
if (result.isConfirmed) {
  // ejecutar acción
}
```

**Archivos que ya usan SweetAlert2 (referencia):**
- `src/components/OrderEditor.jsx`
- `src/components/AdminMenu.jsx`
- `src/components/AdminOfflineStatus.jsx`

---

## 2. Diseño de cards (OrderEditor.jsx)

### Cards de categorías y productos en el panel de búsqueda

- **Imagen**: como fondo (`background-image: cover`) con degradado atenuado (`linear-gradient` negro 30-55%) para que sea textura complementaria, no elemento dominante.
- **Nombre del producto**: elemento principal, centrado, blanco, `fontWeight: 800`, `textShadow` para legibilidad.
- **Precios**: dos chips bajo el nombre — individual (verde `rgba(16,185,129,0.9)`) y orden (morado `rgba(167,139,250,0.9)`).
- **Badge de tipo**: esquina superior izquierda (`🥤 Bebida` azul, `🍽️ Alimento` verde).
- **Sin espacios vacíos**: contenido distribuido con `flex: 1`, `justifyContent: 'center'`, `gap` entre elementos.
- **Altura dinámica**: `minHeight` en lugar de `height` fija.

### Drag-drop de productos

- Las cards de productos son `draggable={true}` con `onDragStart` que serializa el producto en `dataTransfer`.
- El área de productos solicitados (columna izquierda) acepta `onDrop`, `onDragOver`, `onDragEnter`, `onDragLeave`.
- Al soltar, se reconstruye el producto y se abre el modal configurador (`handleOpenAddModalFromDrag`).
- Estado: `draggedProductId`, `dragOverProductId`, `dragOverOrder` para feedback visual.

---

## 3. PWA / Offline

- `src/db/syncQueue.js`: cola de sincronización con `syncNow()`, `startSync(30000)`, `stopSync()`.
- `src/db/localStore.js`: IndexedDB wrapper para categorías, productos, mesas, clientes, órdenes, staff.
- `src/services/offlineService.js`: wrappers `*Offline()` con fallback a IndexedDB cuando no hay internet.
- `src/components/AdminOfflineStatus.jsx`: pestaña de admin con estado de sincronización, cola pendiente/fallida y botón "Sincronizar ahora".
- Service Worker requiere **primera carga con internet** para precachear archivos.

---

## 4. Impresión térmica

- `print-proxy/server.js`: WebSocket `:8080`, Health `:8081`, bindeado a `0.0.0.0`.
- Auto-registra IP local en Supabase Edge Function `print-proxy-config`.
- Requiere firewall Windows puerto 8080 abierto para acceso desde tabletas.
