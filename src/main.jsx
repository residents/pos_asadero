import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import './index.css'
import App from './App.jsx'
import { registerSW } from 'virtual:pwa-register'
import { initOnlineListener, startSync } from './db/syncQueue'

// Servicio SW para actualizaciones forzadas de PWA
registerSW({
  onNeedRefresh: () => {
    // Notificar a la UI que hay una actualización disponible
    window.dispatchEvent(new CustomEvent('pwa-update-available'))
  },
  onOfflineReady: () => {},
})

// Iniciar sincronización automática y listener de conectividad
initOnlineListener();
startSync(30000);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
