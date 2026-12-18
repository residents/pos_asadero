// printProxy.js - Cliente WebSocket para impresión silenciosa via proxy local

const STORAGE_KEY = 'print_proxy_config';

function getStoredConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return null;
}

function storeConfig(config) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...config, storedAt: Date.now() }));
  } catch { /* ignore */ }
}

class PrintProxy {
  constructor() {
    this.ws = null;
    const stored = getStoredConfig();
    this.url = stored?.url || import.meta.env.VITE_PRINT_PROXY_URL || 'ws://localhost:8080';
    this.supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
    this.supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
    this.deviceId = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 10;
    this.reconnectDelay = 1000;
    this.messageQueue = [];
    this.listeners = new Set();
    this.isConnecting = false;
    this.status = 'disconnected'; // disconnected, connecting, connected, error
    this.pendingPrints = new Map();
    this._msgHandlers = [];
  }

  // Establecer URL dinámicamente (desde config remoto)
  setUrl(url, deviceId = null) {
    if (url && url !== this.url) {
      this.url = url;
      storeConfig({ url, deviceId });
      // Reconectar con la nueva URL
      if (this.ws) {
        this.ws.close();
      }
      this.ws = null;
      this.reconnectAttempts = 0;
      this.status = 'disconnected';
      this.connect();
    }
    if (deviceId) this.deviceId = deviceId;
  }

  // Obtener configuración de print proxy desde el servidor remoto
  async fetchPrintProxyConfig(deviceId = null, accessToken = null) {
    if (!this.supabaseUrl || !this.supabaseAnonKey) {
      console.log('[PrintProxy] Sin credenciales de Supabase, usando config local');
      return null;
    }

    try {
      const headers = {
        'Content-Type': 'application/json',
      };
      // Usar token de usuario si está disponible, sino anon key
      if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      } else {
        headers['apikey'] = this.supabaseAnonKey;
        headers['Authorization'] = `Bearer ${this.supabaseAnonKey}`;
      }
      if (deviceId) headers['x-device-id'] = deviceId;

      const res = await fetch(`${this.supabaseUrl}/functions/v1/print-proxy-config`, {
        method: 'GET',
        headers,
      });

      if (!res.ok) {
        console.error('[PrintProxy] Error obteniendo config remoto:', res.status);
        return null;
      }

      const data = await res.json();
      if (data.success && data.print_proxy) {
        const proxy = data.print_proxy;
        const wsUrl = `ws://${proxy.local_ip}:${proxy.local_port}`;
        this.setUrl(wsUrl, data.device_id || deviceId);
        storeConfig({
          url: wsUrl,
          deviceId: data.device_id || deviceId,
          proxy,
        });
        console.log(`[PrintProxy] Config remoto obtenido: ${wsUrl}`);
        return { proxy, deviceId: data.device_id || deviceId };
      }

      return null;
    } catch (err) {
      console.error('[PrintProxy] Excepción obteniendo config remoto:', err.message);
      return null;
    }
  }

  // Notificar a listeners de cambio de estado
  notifyStatusChange() {
    this.listeners.forEach(cb => cb(this.status));
  }

  onStatusChange(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  connect() {
    if (this.ws?.readyState === WebSocket.OPEN || this.isConnecting) return;

    this.isConnecting = true;
    this.status = 'connecting';
    this.notifyStatusChange();

    try {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        console.log('[PrintProxy] Conectado a proxy de impresión');
        this.isConnecting = false;
        this.reconnectAttempts = 0;
        this.status = 'connected';
        this.notifyStatusChange();

        // Enviar mensajes encolados
        this.flushQueue();
      };

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          this.handleMessage(msg);
          if (this._msgHandlers) {
            this._msgHandlers.forEach((wrapper) => wrapper(msg));
          }
        } catch (err) {
          console.error('[PrintProxy] Error parseando mensaje:', err);
        }
      };

      this.ws.onclose = () => {
        console.log('[PrintProxy] Desconectado');
        this.isConnecting = false;
        this.ws = null;
        this.status = 'disconnected';
        this.notifyStatusChange();
        this.scheduleReconnect();
      };

      this.ws.onerror = (err) => {
        console.error('[PrintProxy] Error:', err);
        this.status = 'error';
        this.notifyStatusChange();
      };
    } catch (err) {
      console.error('[PrintProxy] Error creando conexión:', err);
      this.isConnecting = false;
      this.status = 'error';
      this.notifyStatusChange();
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('[PrintProxy] Máximo de reintentos alcanzado');
      return;
    }
    
    const delay = Math.min(this.reconnectDelay * Math.pow(2, this.reconnectAttempts), 30000);
    this.reconnectAttempts++;
    
    console.log(`[PrintProxy] Reintentando en ${delay}ms (intento ${this.reconnectAttempts})`);
    setTimeout(() => this.connect(), delay);
  }

  handleMessage(msg) {
    switch (msg.type) {
      case 'welcome':
        console.log('[PrintProxy] Bienvenido, impresora:', msg.printerConnected ? 'conectada' : 'desconectada');
        break;
      case 'pong':
        // Respuesta a ping
        break;
      case 'print_result':
        // Respuesta a impresión
        if (msg.success) {
          console.log('[PrintProxy] Impresión exitosa');
        } else {
          console.error('[PrintProxy] Error imprimiendo:', msg.error);
        }
        break;
    }
  }

  flushQueue() {
    while (this.messageQueue.length > 0 && this.ws?.readyState === WebSocket.OPEN) {
      const msg = this.messageQueue.shift();
      this.ws.send(JSON.stringify(msg));
    }
  }

  send(msg) {
    const data = JSON.stringify(msg);
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(data);
    } else {
      this.messageQueue.push(msg);
      if (!this.isConnecting && this.status !== 'connected') {
        this.connect();
      }
    }
  }

  // API pública
  print(htmlOrData, orderData = {}, msgType = 'print') {
    console.log('[PrintProxy] Enviando impresión:', { msgType, orderData, hasReceiptData: msgType === 'print_receipt' });
    return new Promise((resolve, reject) => {
      const msgId = Date.now() + Math.random();
      let settled = false;
      const cleanup = () => {
        if (this.pendingPrints.has(msgId)) this.pendingPrints.delete(msgId);
      };
      const handleResponse = (msg) => {
        if (msg.type === 'print_result' && (msg.msgId === msgId || msg.msgId == null)) {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          this.off('message', handleResponse);
          cleanup();
          if (msg.success) resolve(msg);
          else reject(new Error(msg.error || 'Error de impresión en proxy'));
        }
      };
      this.pendingPrints.set(msgId, { resolve, reject });
      this.on('message', handleResponse);

      const sendPrint = () => {
        if (msgType === 'print_receipt') {
          this.send({ type: 'print_receipt', ...htmlOrData, msgId });
        } else {
          this.send({ type: 'print', html: htmlOrData, orderData, msgId });
        }
      };

      if (this.ws?.readyState === WebSocket.OPEN) {
        sendPrint();
      } else {
        this.connect();
        const waitInterval = setInterval(() => {
          if (this.ws?.readyState === WebSocket.OPEN) {
            clearInterval(waitInterval);
            sendPrint();
          }
        }, 100);
        setTimeout(() => clearInterval(waitInterval), 5000);
      }

      // Timeout de seguridad
      const timeoutId = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.off('message', handleResponse);
        cleanup();
        console.error('[PrintProxy] Timeout de impresión (30s) msgId=', msgId);
        reject(new Error('Timeout de impresión: no se recibió respuesta del proxy'));
      }, 30000);
    });
  }

  // Método independiente para imprimir comandas de cocina/barra (sin pasar por print legacy HTML)
  printStation(stationReceiptData) {
    return new Promise((resolve, reject) => {
      const msgId = Date.now() + Math.random();
      let settled = false;
      const cleanup = () => {
        if (this.pendingPrints.has(msgId)) this.pendingPrints.delete(msgId);
      };
      const handleResponse = (msg) => {
        if (msg.type === 'print_result' && (msg.msgId === msgId || msg.msgId == null)) {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          this.off('message', handleResponse);
          cleanup();
          if (msg.success) resolve(msg);
          else reject(new Error(msg.error || 'Error de impresión en proxy'));
        }
      };
      this.pendingPrints.set(msgId, { resolve, reject });
      this.on('message', handleResponse);

      const sendPrint = () => {
        this.send({ type: 'print_station', ...stationReceiptData, msgId });
      };

      console.log('[PrintProxy] Enviando comanda de estación:', { type: 'print_station', station: stationReceiptData.station, order: stationReceiptData.order?.orderNumber });

      if (this.ws?.readyState === WebSocket.OPEN) {
        sendPrint();
      } else {
        this.connect();
        const waitInterval = setInterval(() => {
          if (this.ws?.readyState === WebSocket.OPEN) {
            clearInterval(waitInterval);
            sendPrint();
          }
        }, 100);
        setTimeout(() => clearInterval(waitInterval), 5000);
      }

      // Timeout de seguridad
      const timeoutId = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.off('message', handleResponse);
        cleanup();
        console.error('[PrintProxy] Timeout de impresión de estación (30s) msgId=', msgId);
        reject(new Error('Timeout de impresión de estación: no se recibió respuesta del proxy'));
      }, 30000);
    });
  }

  ping() {
    return new Promise((resolve) => {
      const handlePong = (msg) => {
        if (msg.type === 'pong') {
          this.off('message', handlePong);
          resolve(msg.printerConnected);
        }
      };
      this.on('message', handlePong);
      this.send({ type: 'ping' });
      setTimeout(() => { this.off('message', handlePong); resolve(false); }, 5000);
    });
  }

  // Event helpers simples
  on(event, callback) {
    if (event === 'message') {
      const wrapper = (msg) => callback(msg);
      if (!this._msgWrappers) this._msgWrappers = new Map();
      this._msgWrappers.set(callback, wrapper);
      if (!this._msgHandlers) this._msgHandlers = [];
      this._msgHandlers.push(wrapper);
    }
  }

  off(event, callback) {
    if (event === 'message' && this._msgHandlers) {
      const wrapper = this._msgWrappers?.get(callback);
      const target = wrapper || callback;
      const idx = this._msgHandlers.indexOf(target);
      if (idx >= 0) this._msgHandlers.splice(idx, 1);
      if (wrapper) this._msgWrappers.delete(callback);
    }
  }

  getStatus() {
    return this.status;
  }

  isReady() {
    return this.status === 'connected' && this.ws?.readyState === WebSocket.OPEN;
  }
}

// Singleton
export const printProxy = new PrintProxy();

// Auto-conectar al importar: primero intenta obtener config remoto, luego conecta
(async () => {
  await printProxy.fetchPrintProxyConfig();
  printProxy.connect();
})();

// Helper para imprimir ticket HTML (legacy - usado por cocina/barra)
export async function printTicket(html, orderData) {
  return printProxy.print(html, orderData);
}

// Helper para imprimir ticket de recibo/cobro usando objeto estructurado (layout en proxy)
export async function printReceipt(receiptData) {
  return printProxy.print(receiptData, {}, 'print_receipt');
}

// Helper para imprimir comanda de cocina/barra usando objeto estructurado (layout en proxy)
export async function printStationReceipt(stationReceiptData) {
  return printProxy.printStation(stationReceiptData);
}