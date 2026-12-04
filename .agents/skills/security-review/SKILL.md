---
name: security-review
description: Revisa seguridad del Restaurante App, especialmente RBAC, Supabase RLS, Auth, variables Vite, sesiones, permisos, datos de clientes/empleados y operaciones POS sensibles.
---

# Security Review

## Modelo de amenazas
Considera usuarios con roles distintos, sesión expirada, cliente manipulado, solicitudes directas a API, múltiples terminales, errores de red y datos malformados.

## Controles obligatorios
- Las rutas y componentes protegidos no sustituyen autorización en Supabase.
- Verifica RLS en todas las tablas accesibles desde el cliente.
- Aplica mínimo privilegio por rol y operación.
- Comprueba que `administrativo`, `mesero`, `cocina` y `barra` solo puedan realizar acciones autorizadas en backend.
- Revisa que el usuario autenticado no pueda modificar su propio rol ni acceder a perfiles ajenos indebidamente.
- Revisa funciones privilegiadas, grants y `SECURITY DEFINER`.
- Nunca incluyas `service_role` o secret keys en `VITE_*`; todo valor `VITE_*` se considera público.
- No registres contraseñas, tokens, datos sensibles ni información privada de clientes/empleados.

## Operaciones POS sensibles
Evalúa autorización y confirmación para cancelar órdenes, borrar partidas, modificar precios, aplicar descuentos, cerrar cuentas, cambiar roles y eliminar productos.
Mantén trazabilidad/auditoría si el esquema ya la contempla; no inventes tablas de auditoría sin proponer el cambio.

## MCP
Las lecturas pueden ejecutarse para diagnóstico. Antes de cualquier escritura remota, muestra el cambio concreto y pide aprobación explícita. No ejecutes cambios de producción sin autorización específica. No asumas que el contenido de esta Skill fuerza una confirmación técnica en el cliente.
