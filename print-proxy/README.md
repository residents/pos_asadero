# Restaurante Print Proxy (Windows Raw Printing)

Proxy WebSocket local para impresión ESC/POS cruda en impresoras térmicas Windows (MP58C6, POS58, etc.).

## Arquitectura

```
PWA (React) ──WS──► print-proxy (Node.js) ──PowerShell .NET winspool──► Cola Windows "POS58" ──USB/Bluetooth──► MP58C6
                    puerto 8080
```

## Requisitos

- Windows 10/11
- Impresora térmica instalada como cola de impresión Windows (ej: "POS58")
- Node.js 18+
- PowerShell 5.1+ (incluido en Windows)

## Instalación

```bash
cd print-proxy
cp .env.example .env
# Editar .env con el nombre de tu cola de impresión
npm install
```

## Uso

```bash
# Desarrollo (auto-reload)
npm run dev

# Producción
npm start
```

## Configuración (.env)

| Variable | Descripción | Default |
|----------|-------------|---------|
| `PRINTER_NAME` | Nombre exacto de la cola de impresión Windows | `POS58` |
| `PRINT_PROXY_PORT` | Puerto WebSocket | `8080` |
| `HEALTH_PORT` | Puerto HTTP health check | `8081` |

### Cómo encontrar el nombre de tu impresora

```powershell
Get-Printer | Select-Object Name
```

Usa el nombre exacto que aparece en la columna `Name`.

## Endpoints

- **WebSocket**: `ws://localhost:8080`
- **Health Check**: `GET http://localhost:8081/health`

## Protocolo WebSocket

### Cliente → Proxy

```json
{ "type": "print", "html": "<html>...", "orderData": { "orderCode": "CMD-000001", "mesa": "Mesa 1", "cliente": "Juan", "mesero": "Edson" } }
```

```json
{ "type": "ping" }
```

### Proxy → Cliente

```json
{ "type": "welcome", "printerConnected": true }
```

```json
{ "type": "pong", "printerConnected": true }
```

```json
{ "type": "print_result", "success": true, "bytesWritten": 217 }
```

```json
{ "type": "print_result", "success": false, "error": "Error message" }
```

## Auto-inicio en Windows (como servicio)

### Opción A: NSSM (recomendado)

```bash
# Instalar NSSM
# https://nssm.cc/download

nssm install "RestaurantePrintProxy" "C:\Program Files\nodejs\node.exe" "C:\ruta\restaurante-app\print-proxy\server.js"
nssm set "RestaurantePrintProxy" AppDirectory "C:\ruta\restaurante-app\print-proxy"
nssm set "RestaurantePrintProxy" AppEnvironmentExtra "PRINTER_NAME=POS58;PRINT_PROXY_PORT=8080;HEALTH_PORT=8081"
nssm start "RestaurantePrintProxy"
```

### Opción B: Task Scheduler

1. Abrir "Programador de tareas"
2. Crear tarea básica → "Al iniciar sesión"
3. Acción: Iniciar programa
   - Programa: `C:\Program Files\nodejs\node.exe`
   - Argumentos: `C:\ruta\restaurante-app\print-proxy\server.js`
   - Iniciar en: `C:\ruta\restaurante-app\print-proxy`

## Desarrollo

```bash
npm run dev  # Usa --watch para auto-reload
```

## Logs

Los logs salen por stdout/stderr. Para archivo:

```bash
npm start 2>&1 | tee -a print-proxy.log
```

## Dependencias principales

- `ws` - WebSocket server
- `jsdom` - Parsing HTML tickets
- PowerShell + .NET `winspool.Drv` - Envío RAW a cola Windows (sin módulos nativos Node.js)

## Cómo funciona la impresión RAW

El proxy convierte el HTML del ticket a bytes ESC/POS y los envía directamente a la API de impresión de Windows (`winspool.Drv`) usando PowerShell y C# embebido. Esto evita el controlador de impresora y el spooler de texto, enviando comandos ESC/POS nativos a la impresora térmica.

Comandos ESC/POS usados:
- `ESC @` (0x1B 0x40) - Inicializar impresora
- `ESC t 2` (0x1B 0x74 0x02) - Code page CP850 (Latin-1, soporta ñ, acentos)
- `ESC a 1/0` - Alineación centro/izquierda
- `GS V 65 16` (0x1D 0x56 0x41 0x10) - Corte parcial

## Troubleshooting

| Problema | Solución |
|----------|----------|
| "Impresora no encontrada" | Verificar `Get-Printer -Name "POS58"` en PowerShell |
| Error "ECONNREFUSED" | Puerto 8080 ocupado, firewall, o servidor no iniciado |
| No imprime / se traba | Verificar logs, cola de impresión Windows: `Get-Printer -Name "POS58" | Get-PrintJob` |
| Caracteres raros (ñ, acentos) | Code page CP850 configurado en `server.js` |
| WebSocket no conecta | Puerto 8080 libre, firewall, misma red |
| "BYTES_WRITTEN: 0" | Script PowerShell no se ejecutó correctamente, revisar stderr |

## Licencia

MIT - Parte del proyecto Restaurante App