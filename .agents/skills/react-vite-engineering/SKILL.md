---
name: react-vite-engineering
description: Implementa y revisa el frontend del Restaurante App con React 19, Hooks, Vite 8, React Router DOM 7, JSX, CSS modular y Lucide React.
---

# React + Vite Engineering

## Convenciones
- Usa componentes funcionales y Hooks; evita componentes de clase salvo que el proyecto ya los requiera.
- Confirma APIs compatibles con React 19.2.4, Vite 8.0.4 y React Router DOM 7.14.1 instalados en `package.json`.
- Mantén componentes pequeños y reutilizables; separa presentación, estado y acceso a datos.
- Reutiliza estilos CSS modulares y tokens existentes. No agregues Tailwind, UI kits ni otro sistema de estilos sin aprobación.
- Usa Lucide React para iconografía; no sustituyas iconos por emojis.
- Mantén diseño responsive y táctil: targets amplios, jerarquía clara, estados visibles y controles aptos para tablets/terminales POS.

## React
- Respeta las reglas de Hooks.
- Usa estado local para UI local y Context para estado realmente compartido.
- Evita efectos para calcular valores que puedan derivarse durante render.
- Limpia suscripciones, listeners y timers en el ciclo de vida.
- Usa keys estables en listas.
- Maneja loading, error, vacío, éxito y desconexión.

## Enrutamiento y RBAC
- Conserva rutas y layouts de `src/App.jsx` y `src/components/Layout.jsx`.
- Usa el mecanismo existente de React Router DOM v7.
- No dupliques reglas de roles en múltiples componentes si pueden centralizarse.
- La protección de rutas es UX; RLS/backend debe aplicar la seguridad real.

## UX para POS
- Prioriza rapidez de operación y pocos pasos para mesero, cocina y barra.
- Evita interacciones que dependan de hover.
- Evita perder una comanda por rerender, navegación o reconexión.
- Confirma acciones sensibles como cancelar, borrar o cerrar cuentas.
- Presenta estados de pedido inequívocos y sincronizados con backend.
- Mantén interfaces KDS legibles a distancia y actualizaciones sin parpadeos.

## CSS
- Respeta el sistema de estilos existente y encapsula estilos por componente cuando proceda.
- No uses selectores globales que alteren accidentalmente otras pantallas.
- Comprueba tablet, escritorio y tamaños estrechos.
- Incluye focus visible, contraste, labels y navegación por teclado.

## Verificación
Ejecuta scripts reales de `package.json` (lint, test, build) si existen. Comprueba `npm run dev` cuando proceda. No inventes scripts.
