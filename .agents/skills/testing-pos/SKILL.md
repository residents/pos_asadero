---
name: testing-pos
description: Prueba, depura y revisa regresiones del Restaurante App React/Vite/Supabase, incluyendo roles, comandas, KDS, Realtime y modo offline.
---

# Testing POS

## Preparación
- Lee `package.json` para identificar scripts y herramientas reales.
- Usa datos sintéticos y un proyecto Supabase de desarrollo.
- No alteres comandas, usuarios o ventas reales para probar.
- Identifica qué roles, páginas, servicios y tablas toca el cambio.

## Casos por flujo
- Login: credenciales válidas/inválidas, sesión expirada y logout.
- RBAC: cada rol entra solo a las vistas permitidas y no puede ejecutar acciones ajenas mediante llamadas directas.
- Mesero: mesas, apertura de cuenta, captura, edición y envío de comanda.
- Cocina/barra: recepción de partidas correctas, transiciones válidas y sincronización entre terminales.
- Administrativo: CRUD de categorías/productos, personal, clientes, promociones y reportes según permisos.
- Offline: fallback a `src/mocks/data.js`, recuperación de conexión y distinción entre cambios locales y confirmados.
- Realtime: eventos duplicados, reconexión, orden de eventos y limpieza de suscripciones.

## Estrategia
- Unitarias para funciones de dominio y transformación de datos.
- Integración para `restaurantService.js`, Supabase y políticas RLS.
- Componentes para estados de UI y controles por rol.
- E2E para recorridos críticos si el proyecto ya tiene framework configurado.

## Reporte
Indica comandos realmente ejecutados, resultados, escenarios no probados y riesgos restantes. No inventes una suite ni declares éxito sin ejecutar.
