import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import { spawn } from 'child_process';
import { writeFileSync, unlinkSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { createRequire } from 'module';
import { networkInterfaces } from 'os';

const require = createRequire(import.meta.url);

const PRINTER_NAME = process.env.PRINTER_NAME || 'POS58';
const WS_PORT = parseInt(process.env.PRINT_PROXY_PORT || '8080', 10);
const HEALTH_PORT = parseInt(process.env.HEALTH_PORT || '8081', 10);
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const ADMIN_USER_ID = process.env.ADMIN_USER_ID || '';
const RESTAURANT_ID = process.env.RESTAURANT_ID || 'default';
const HEARTBEAT_INTERVAL_MS = parseInt(process.env.HEARTBEAT_INTERVAL_MS || '30000', 10);

// Detectar IP local (no localhost, prefer IPv4)
function getLocalIP() {
  const nets = networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal && net.address) {
        return net.address;
      }
    }
  }
  return '0.0.0.0';
}

const LOCAL_IP = getLocalIP();

// Registrar el print proxy en el servidor remoto (Supabase Edge Function)
async function registerPrintProxy() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !ADMIN_USER_ID) {
    console.log('[PRINT-PROXY] Variables de Supabase no configuradas, omitiendo registro remoto');
    return;
  }

  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/print-proxy-config`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        local_ip: LOCAL_IP,
        local_port: WS_PORT,
        health_port: HEALTH_PORT,
        printer_name: PRINTER_NAME,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      console.log(`[PRINT-PROXY] Registrado en servidor remoto: ${LOCAL_IP}:${WS_PORT}`, data);
    } else {
      console.error('[PRINT-PROXY] Error registrando print proxy:', res.status, await res.text());
    }
  } catch (err) {
    console.error('[PRINT-PROXY] Excepción al registrar print proxy:', err.message);
  }
}

// Heartbeat periódico para mantener last_seen actualizado
let heartbeatTimer = null;
function startHeartbeat() {
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  heartbeatTimer = setInterval(() => {
    registerPrintProxy();
  }, HEARTBEAT_INTERVAL_MS);
  console.log(`[PRINT-PROXY] Heartbeat iniciado cada ${HEARTBEAT_INTERVAL_MS}ms`);
}

// PowerShell script for raw printing via .NET winspool
const RAW_PRINT_PS = `
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

$code = @'
using System;
using System.Runtime.InteropServices;

public class RawPrinterHelper
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public class DOCINFOA
    {
        [MarshalAs(UnmanagedType.LPStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPStr)] public string pDataType;
    }

    [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool OpenPrinter([MarshalAs(UnmanagedType.LPStr)] string szPrinter, out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, Int32 level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);

    [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, Int32 dwCount, out Int32 dwWritten);

    public static bool SendBytesToPrinter(string szPrinterName, byte[] pBytes)
    {
        IntPtr hPrinter = IntPtr.Zero;
        DOCINFOA di = new DOCINFOA();
        di.pDocName = "Raw Print Job";
        di.pDataType = "RAW";

        if (!OpenPrinter(szPrinterName, out hPrinter, IntPtr.Zero))
        {
            Console.WriteLine("OpenPrinter failed: " + Marshal.GetLastWin32Error());
            return false;
        }

        if (!StartDocPrinter(hPrinter, 1, di))
        {
            Console.WriteLine("StartDocPrinter failed: " + Marshal.GetLastWin32Error());
            ClosePrinter(hPrinter);
            return false;
        }

        if (!StartPagePrinter(hPrinter))
        {
            Console.WriteLine("StartPagePrinter failed: " + Marshal.GetLastWin32Error());
            EndDocPrinter(hPrinter);
            ClosePrinter(hPrinter);
            return false;
        }

        IntPtr pUnmanagedBytes = Marshal.AllocCoTaskMem(pBytes.Length);
        Marshal.Copy(pBytes, 0, pUnmanagedBytes, pBytes.Length);

        Int32 dwWritten = 0;
        bool bSuccess = WritePrinter(hPrinter, pUnmanagedBytes, pBytes.Length, out dwWritten);

        Marshal.FreeCoTaskMem(pUnmanagedBytes);

        EndPagePrinter(hPrinter);
        EndDocPrinter(hPrinter);
        ClosePrinter(hPrinter);

        if (!bSuccess)
        {
            Console.WriteLine("WritePrinter failed: " + Marshal.GetLastWin32Error());
        }
        else
        {
            Console.WriteLine("BYTES_WRITTEN:" + dwWritten);
        }

        return bSuccess;
    }
}
'@

Add-Type -TypeDefinition $code -Language CSharp

$bytesBase64 = $args[0]
$bytes = [Convert]::FromBase64String($bytesBase64)
$result = [RawPrinterHelper]::SendBytesToPrinter("${PRINTER_NAME}", $bytes)
if ($result) { exit 0 } else { exit 1 }
`;

function buildReceiptBytes(receiptData) {
  const width = 32;
  const line = '-'.repeat(width);
  const dots = '.'.repeat(width);
  const cut = '-'.repeat(width);
  const center = (text) => {
    const t = String(text || '').length;
    const sp = Math.max(0, Math.floor((width - t) / 2));
    return ' '.repeat(sp) + String(text || '');
  };
  const padRight = (text, len) => String(text || '') + ' '.repeat(Math.max(0, len - String(text || '').length));
  const padLeft = (text, len) => ' '.repeat(Math.max(0, len - String(text || '').length)) + String(text || '');

  const order = receiptData.order || {};
  const orderCode = order.orderNumber || `CMD-${order.id || ''}`;
  const dateStr = new Date(order.createdAt || Date.now()).toLocaleString('es-MX');
  const title = order.title || 'ASADERO TIO MARKOS';
  const thanks = order.thanks || '¡Gracias por su visita!';

  // Construir bytes ESC/POS para impresora térmica 58mm
  const commands = [];

  // ESC @ - Initialize printer
  commands.push(0x1B, 0x40);

  // ESC t 2 - Code page CP850 (Latin-1)
  commands.push(0x1B, 0x74, 0x02);

  // Center alignment
  commands.push(0x1B, 0x61, 0x01);

  // Dots header
  commands.push(...Buffer.from(dots + '\n', 'utf8'));

  // Title
  commands.push(...Buffer.from(center(title) + '\n', 'utf8'));

  // Order code
  commands.push(...Buffer.from(center(orderCode) + '\n', 'utf8'));

  // Date/time
  commands.push(...Buffer.from(center(dateStr) + '\n', 'utf8'));

  // Separator
  commands.push(...Buffer.from(line + '\n', 'utf8'));

  // Left alignment
  commands.push(0x1B, 0x61, 0x00);

  // Mesa
  const mesa = order.table || '-';
  commands.push(...Buffer.from(`Mesa: ${mesa}\n`, 'utf8'));

  // Cliente
  const cliente = order.client || 'Anonimo';
  commands.push(...Buffer.from(`Cliente: ${cliente}\n`, 'utf8'));

  // Mesero
  const mesero = order.waiterName || '-';
  commands.push(...Buffer.from(`Mesero: ${mesero}\n`, 'utf8'));

  // Separator
  commands.push(...Buffer.from(line + '\n', 'utf8'));

  // Items: nombre a la izquierda, precio a la derecha con puntos separados
  const items = order.items || [];
  items.forEach(it => {
    const name = `${(it.quantity || 1)}x ${it.name || ''}`;
    // it.price ya viene como total de línea (unit_price * quantity) desde el frontend
    const price = money(Number(it.price || 0));
    const nameLen = name.length;
    const priceLen = price.length;
    const dotsLen = Math.max(0, width - nameLen - priceLen - 2);
    const dots = '.'.repeat(dotsLen);
    const row = name + ' ' + dots + ' ' + price;
    const finalRow = row.length > width ? row.substring(0, width) : row + ' '.repeat(width - row.length);
    commands.push(...Buffer.from(finalRow + '\n', 'utf8'));
    console.log(`[PRINT-PROXY] Item: qty=${it.quantity || 1}, name=${it.name || ''}, price=${price}`);
  });

  // Separator + Total
  commands.push(...Buffer.from(line + '\n', 'utf8'));
  const totalStr = money(order.total || 0);
  const totalRow = padRight('Total', width - totalStr.length) + padLeft(totalStr, totalStr.length);
  commands.push(...Buffer.from(totalRow + '\n', 'utf8'));

  // Separator
  commands.push(...Buffer.from(line + '\n', 'utf8'));

  // Feed lines
  commands.push(...Buffer.from('\n\n', 'utf8'));

  // Thanks message centered
  commands.push(...Buffer.from(center(thanks) + '\n', 'utf8'));

  // Feed lines
  commands.push(...Buffer.from('\n\n', 'utf8'));
  
  // Cut line
  commands.push(...Buffer.from(cut + '\n', 'utf8'));

  // GS V 65 16 - Partial cut
  commands.push(0x1D, 0x56, 0x41, 0x10);

  return Buffer.from(commands);
}

function money(n) {
  return `$${Number(n || 0).toFixed(2)}`;
}

// Build station ticket bytes (kitchen/barra) from structured object
function buildStationReceiptBytes(stationReceiptData) {
  const width = 32;
  const line = '-'.repeat(width);
  const dots = '.'.repeat(width);
  const cut = '-'.repeat(width);
  const center = (text) => {
    const t = String(text || '').length;
    const sp = Math.max(0, Math.floor((width - t) / 2));
    return ' '.repeat(sp) + String(text || '');
  };

  const station = stationReceiptData.station || 'kitchen';
  const title = stationReceiptData.title || (station === 'kitchen' ? 'COCINA' : 'BARRA');
  const order = stationReceiptData.order || {};
  const orderCode = order.orderNumber || `CMD-${order.id || ''}`;
  const dateStr = new Date(order.createdAt || Date.now()).toLocaleString('es-MX');
  const items = order.items || [];

  const commands = [];

  // ESC @ - Initialize printer
  commands.push(0x1B, 0x40);

  // ESC t 2 - Code page CP850 (Latin-1)
  commands.push(0x1B, 0x74, 0x02);

  // Center alignment
  commands.push(0x1B, 0x61, 0x01);

  // Dots header
  commands.push(...Buffer.from(dots + '\n', 'utf8'));

  // Title
  commands.push(...Buffer.from(center(title) + '\n', 'utf8'));

  // Order code
  commands.push(...Buffer.from(center(orderCode) + '\n', 'utf8'));

  // Date/time
  commands.push(...Buffer.from(center(dateStr) + '\n', 'utf8'));

  // Separator
  commands.push(...Buffer.from(line + '\n', 'utf8'));

  // Left alignment
  commands.push(0x1B, 0x61, 0x00);

  // Mesa
  commands.push(...Buffer.from(`Mesa: ${order.table || '-'}\n`, 'utf8'));

  // Cliente
  commands.push(...Buffer.from(`Cliente: ${order.client || 'Anónimo'}\n`, 'utf8'));

  // Mesero
  commands.push(...Buffer.from(`Mesero: ${order.waiterName || '-'}\n`, 'utf8'));

  // Separator
  commands.push(...Buffer.from(line + '\n', 'utf8'));

  // Items
  items.forEach(it => {
    const name = `${(it.quantity || 1)}x ${it.name || ''}`;
    commands.push(...Buffer.from(name + '\n', 'utf8'));

    // Modifiers
    if (it.modifiers && it.modifiers.length > 0) {
      const modStr = '  + ' + it.modifiers.join(', ');
      commands.push(...Buffer.from(modStr + '\n', 'utf8'));
    }

    // Notes
    if (it.notes) {
      commands.push(...Buffer.from(`  Detalles: ${it.notes}\n`, 'utf8'));
    }

    // Cancelled legend
    if (it.type === 'cancelled') {
      commands.push(...Buffer.from('  CANCELADO\n', 'utf8'));
    }
  });

  // Separator
  commands.push(...Buffer.from(line + '\n', 'utf8'));

  // Feed lines
  commands.push(...Buffer.from('\n\n', 'utf8'));

  // Cut line
  commands.push(...Buffer.from(cut + '\n', 'utf8'));

  // GS V 65 16 - Partial cut
  commands.push(0x1D, 0x56, 0x41, 0x10);

  return Buffer.from(commands);
}

// Legacy HTML parsing for backwards compatibility (kitchen/barra tickets)
function htmlToRawBytesLegacy(html, orderData) {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(html);
  const doc = dom.window.document;
  
  const title = doc.querySelector('h2')?.textContent || 'TICKET';
  const centerDivs = doc.querySelectorAll('.center');
  const orderCode = centerDivs[0]?.textContent?.split('\n')[0] || '';
  const dateTime = centerDivs[0]?.textContent?.split('\n')[1] || '';
  
  const divs = doc.querySelectorAll('div');
  let mesa = '', cliente = '', mesero = '';
  divs.forEach(d => {
    const t = d.textContent || '';
    if (t.startsWith('Mesa:')) mesa = t.replace('Mesa:', '').trim();
    else if (t.startsWith('Cliente:')) cliente = t.replace('Cliente:', '').trim();
    else if (t.startsWith('Mesero:')) mesero = t.replace('Mesero:', '').trim();
  });
  
  const rows = [];
  doc.querySelectorAll('table tr').forEach(tr => {
    const td = tr.querySelector('td');
    if (td) rows.push((td.textContent || td.innerText || '').trim());
  });
  
  // Construir bytes ESC/POS para impresora térmica 58mm
  const commands = [];
  
  // ESC @ - Initialize printer
  commands.push(0x1B, 0x40);
  
  // ESC t 2 - Code page CP850 (Latin-1)
  commands.push(0x1B, 0x74, 0x02);
  
  // Center alignment
  commands.push(0x1B, 0x61, 0x01);
  
  // Title
  const titleBytes = Buffer.from(title + '\n', 'utf8');
  commands.push(...titleBytes);
  
  // Order code
  const codeBytes = Buffer.from(orderCode + '\n', 'utf8');
  commands.push(...codeBytes);
  
  // Date/time
  const dtBytes = Buffer.from(dateTime + '\n', 'utf8');
  commands.push(...dtBytes);
  
  // Left alignment
  commands.push(0x1B, 0x61, 0x00);
  
  // Mesa
  const mesaBytes = Buffer.from(`Mesa: ${mesa}\n`, 'utf8');
  commands.push(...mesaBytes);
  
  // Cliente
  const clienteBytes = Buffer.from(`Cliente: ${cliente}\n`, 'utf8');
  commands.push(...clienteBytes);
  
  // Mesero
  const meseroBytes = Buffer.from(`Mesero: ${mesero}\n`, 'utf8');
  commands.push(...meseroBytes);
  
  // Separator
  const sepBytes = Buffer.from('-'.repeat(32) + '\n', 'utf8');
  commands.push(...sepBytes);
  
  // Items
  rows.forEach(row => {
    const rowBytes = Buffer.from(row + '\n', 'utf8');
    commands.push(...rowBytes);
  });
  
  // Separator
  commands.push(...Buffer.from('-'.repeat(32) + '\n', 'utf8'));
  
  // Feed lines
  commands.push(...Buffer.from('\n\n\n', 'utf8'));
  
  // GS V 65 16 - Partial cut
  commands.push(0x1D, 0x56, 0x41, 0x10);
  
  return Buffer.from(commands);
}

async function handlePrint(msg) {
  let rawBytes;
  let orderData;

  console.log(`[PRINT-PROXY] Mensaje recibido: type=${msg.type}`, JSON.stringify(msg, null, 2).substring(0, 500));

  if (msg.type === 'print_receipt') {
    rawBytes = buildReceiptBytes(msg);
    orderData = msg.order || {};
    console.log(`[PRINT-PROXY] Datos de recibo: orderCode=${orderData.orderCode || orderData.orderNumber}, items=${orderData.items?.length || 0}, total=${orderData.total}`);
  } else if (msg.type === 'print_station') {
    rawBytes = buildStationReceiptBytes(msg);
    orderData = msg.order || {};
    console.log(`[PRINT-PROXY] Datos de estación: station=${msg.station}, orderCode=${orderData.orderCode || orderData.orderNumber}, items=${orderData.items?.length || 0}`);
  } else {
    // Legacy HTML print (keep for backwards compatibility)
    rawBytes = htmlToRawBytesLegacy(msg.html, msg.orderData || {});
    orderData = msg.orderData || {};
    console.log(`[PRINT-PROXY] Datos HTML legacy: orderCode=${orderData.orderCode}, orderData keys=${Object.keys(orderData).join(',')}`);
  }

  const bytesBase64 = rawBytes.toString('base64');
  console.log(`[PRINT-PROXY] Bytes generados: ${rawBytes.length} bytes, base64 length: ${bytesBase64.length}`);
  
  // Write PowerShell script to temp file to avoid command line length limits
  const scriptPath = join(tmpdir(), `print-${Date.now()}.ps1`);
  writeFileSync(scriptPath, RAW_PRINT_PS);
  
  return new Promise((resolve, reject) => {
    const ps = spawn('powershell', ['-NoProfile', '-NonInteractive', '-File', scriptPath, bytesBase64], { 
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    });
    
    let stdout = '';
    let stderr = '';
    
    ps.stdout.on('data', (data) => stdout += data.toString());
    ps.stderr.on('data', (data) => stderr += data.toString());
    
    ps.on('close', (code) => {
      // Clean up temp file
      try { unlinkSync(scriptPath); } catch {}
      
      if (code === 0 && stdout.includes('BYTES_WRITTEN:')) {
        const match = stdout.match(/BYTES_WRITTEN:(\d+)/);
        const written = match ? match[1] : 'unknown';
        const orderLabel = orderData.orderCode || orderData.orderNumber || 'UNKNOWN';
        console.log(`[PRINT-PROXY] Impresión RAW enviada a "${PRINTER_NAME}": ${orderLabel} (${written} bytes)`);
        resolve({ success: true, bytesWritten: parseInt(written) });
      } else {
        console.error('[PRINT-PROXY] Error imprimiendo RAW:', stderr || stdout || `Exit code: ${code}`);
        reject(new Error(stderr || stdout || `Exit code: ${code}`));
      }
    });
    
    ps.on('error', (err) => {
      try { unlinkSync(scriptPath); } catch {}
      console.error('[PRINT-PROXY] Error spawn:', err);
      reject(err);
    });
  });
}

// WebSocket Server
const wss = new WebSocketServer({ port: WS_PORT, host: '0.0.0.0' });
console.log(`[PRINT-PROXY] WebSocket server en ws://0.0.0.0:${WS_PORT}`);

wss.on('connection', (ws) => {
  console.log('[PRINT-PROXY] Cliente conectado');
  
  ws.on('message', async (message) => {
    try {
      const msg = JSON.parse(message.toString());
      
      if (msg.type === 'print' || msg.type === 'print_receipt' || msg.type === 'print_station') {
        const result = await handlePrint(msg);
        ws.send(JSON.stringify({ type: 'print_result', success: true, ...result }));
      } else if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', printerConnected: true }));
      }
    } catch (err) {
      console.error('[PRINT-PROXY] Error procesando mensaje:', err);
      ws.send(JSON.stringify({ type: 'print_result', success: false, error: err.message }));
    }
  });
  
  ws.on('close', () => {
    console.log('[PRINT-PROXY] Cliente desconectado');
  });
  
  ws.send(JSON.stringify({ type: 'welcome', printerConnected: true }));
});

// Health check HTTP endpoint
const healthServer = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ 
      status: 'ok', 
      printerConnected: true,
      printerName: PRINTER_NAME
    }));
  } else {
    res.writeHead(404);
    res.end();
  }
});

healthServer.listen(HEALTH_PORT, '0.0.0.0', () => {
  console.log(`[PRINT-PROXY] Health check en http://0.0.0.0:${HEALTH_PORT}/health`);
});

// Registrar print proxy en servidor remoto y iniciar heartbeat
registerPrintProxy();
startHeartbeat();

// Verificar impresora al inicio
const psCheck = spawn('powershell', ['-Command', `Get-Printer -Name "${PRINTER_NAME}"`], { stdio: 'pipe' });
psCheck.on('close', (code) => {
  if (code === 0) {
    console.log(`[PRINT-PROXY] Impresora "${PRINTER_NAME}" encontrada`);
  } else {
    console.warn(`[PRINT-PROXY] ADVERTENCIA: Impresora "${PRINTER_NAME}" NO encontrada`);
  }
});

process.on('SIGINT', () => {
  console.log('\n[PRINT-PROXY] Cerrando...');
  wss.close();
  healthServer.close();
  process.exit(0);
});