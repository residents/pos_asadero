# Restaurante App — Antigravity Skills + Supabase MCP

Paquete de instrucciones de proyecto para el POS del Asadero descrito en la documentación proporcionada.

## Stack cubierto

- React 19.2.4, JavaScript/JSX y Hooks
- Vite 8.0.4
- React Router DOM 7.14.1
- CSS modular y Lucide React
- Supabase PostgreSQL, esquema `asadero`
- `@supabase/supabase-js` 2.119.2
- Supabase Auth, Storage, Realtime y RLS
- RBAC: `administrativo`, `mesero`, `cocina`, `barra`
- Flujo POS: mesas, órdenes, partidas, cocina (KDS), barra (KDS), menú, personal, promociones y reportes
- Fallback offline mediante `src/mocks/data.js`

## Instalación

1. Extrae el contenido de este ZIP en la raíz del repositorio `restaurante-app/`.
2. Comprueba que queden las rutas `.agents/skills/` y `.agents/mcp_config.json`.
3. En `.agents/mcp_config.json`, sustituye `YOUR_SUPABASE_PROJECT_REF` por el Project Reference real.
4. Si ya tienes `.agents/mcp_config.json`, fusiona la entrada `supabase` con el archivo existente. No borres otros servidores MCP.
5. En Antigravity para VS Code, abre el administrador MCP desde el panel del agente, revisa el servidor `supabase` y conéctalo.
6. Completa OAuth en el navegador y verifica que el servidor aparezca conectado.
7. Mantén activadas las aprobaciones manuales de herramientas en Antigravity. No actives auto-approve.

## Seguridad MCP y aprobación

La configuración limita el servidor al `project_ref` indicado y habilita grupos de herramientas para base de datos, documentación, diagnóstico y desarrollo. No establece `read_only=true`, porque el modo solicitado es aprobación antes de cambios.

**Importante:** la aprobación por llamada la aplica el cliente MCP/Antigravity, no el archivo SKILL.md. La Skill instruye al agente a detenerse, explicar el cambio y pedir autorización explícita, pero no es una barrera técnica. Mantén las confirmaciones manuales habilitadas en el cliente y revisa cada llamada de escritura.

Para producción, crea una conexión separada con `read_only=true`. Prueba primero cambios de esquema y políticas en desarrollo/staging.

## Reglas específicas del esquema `asadero`

- Toda consulta de aplicación que opere sobre las tablas del negocio debe usar `.schema('asadero')` en `restaurantService.js`.
- No supongas que el esquema `asadero` está expuesto a la API: comprueba la configuración de schemas expuestos de Supabase y los permisos correspondientes. No cambies esa configuración sin aprobación.
- Respeta el DDL existente `supabase_asadero_schema.sql`; no recrees tablas, columnas, triggers, funciones ni políticas por inferencia.
- Comprueba las políticas RLS y las relaciones reales antes de proponer cambios.
- No asumas que RBAC en React constituye seguridad suficiente: valida permisos en el backend/RLS.

## Variables y secretos

- El frontend puede usar únicamente las claves públicas previstas para cliente (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` o publishable key equivalente según configuración).
- Nunca uses `service_role`, secret keys ni credenciales administrativas en variables `VITE_*`.
- No pegues secretos en prompts ni los incluyas en commits.
- El MCP usa OAuth interactivo; no añadas tokens personales al repositorio.

## Compatibilidad con Ollama/Qwen

Las Skills son instrucciones cargadas por Antigravity, no entrenamiento del modelo. No modifican Ollama, el proxy local ni `qwen2.5-coder:3b`. Cuando Qwen esté seleccionado en Antigravity, podrá recibir estas instrucciones y las herramientas MCP que el cliente exponga.
