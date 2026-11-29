import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { ShieldCheck } from 'lucide-react'
import { useAuth } from './AuthContext.jsx'
import { ACCOUNT_EVENTS, LOGOUT_REASONS } from '../constants/admin.js'
import Toast from '../components/ui/Toast.jsx'

// Servidor de Socket.IO. En desarrollo, VITE_SOCKET_URL = http://localhost:3000; en producción va vacío y se usa el
// mismo origen de la página (el mismo Express sirve el frontend, la API y /socket.io).
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin

const SocketContext = createContext(null)

// Una sola conexión de Socket.IO para toda la app (notificaciones, chat y avisos de la cuenta).
// - Solo se conecta cuando hay sesión (token + usuario ya validado con /auth/me).
// - Al cerrar sesión se desconecta; si cambia el token (otro inicio de sesión), se reconecta con el nuevo.
// - El servidor revisa el token (auth.token) antes de aceptar la conexión.
// - Avisos de la cuenta (los manda el panel de administración):
//   · account:suspended → se cierra la sesión y /login muestra "Tu cuenta fue suspendida...".
//   · account:role-changed → se recarga el usuario (menú, niveles y rutas se actualizan solos) y sale un aviso.
// Va dentro de AuthProvider (main.jsx) porque necesita la sesión.
export function SocketProvider({ children }) {
  const { token, user, logout, refreshUser } = useAuth()
  const userId = user?.id // solo el id: editar el perfil (o cambiar de rol) no debe reconectar
  // Con contraseña temporal el servidor rechaza el socket: se conecta cuando la cambie (llega un token nuevo)
  const mustChangePassword = Boolean(user?.must_change_password)
  const [socket, setSocket] = useState(null)
  const [newRole, setNewRole] = useState(null) // rol nuevo para el aviso, o null si no hay aviso

  useEffect(() => {
    if (!token || !userId || mustChangePassword) return

    const connection = io(SOCKET_URL, { auth: { token } })
    // Se comparte cuando el servidor acepta la conexión (en las reconexiones es el mismo objeto: no re-renderiza)
    connection.on('connect', () => setSocket(connection))
    connection.on('connect_error', (error) => {
      // "No autorizado": el token ya no sirve. La próxima petición a la API recibirá 401 y cerrará la sesión.
      console.warn('Socket.IO no se pudo conectar:', error.message)
    })

    // Justo después el servidor corta todas las conexiones del usuario; logout desmonta este efecto
    connection.on(ACCOUNT_EVENTS.SUSPENDED, () => logout(LOGOUT_REASONS.SUSPENDED))
    connection.on(ACCOUNT_EVENTS.ROLE_CHANGED, async ({ role }) => {
      try {
        await refreshUser()
        setNewRole(role)
      } catch {
        // Si /auth/me falla con 401 el interceptor ya cierra la sesión; si no, el rol se verá al recargar
      }
    })

    return () => {
      connection.disconnect()
      setSocket(null)
      setNewRole(null)
    }
  }, [token, userId, mustChangePassword, logout, refreshUser])

  const closeRoleToast = useCallback(() => setNewRole(null), [])

  return (
    <SocketContext.Provider value={socket}>
      {children}
      {newRole && (
        // key: si cambia otra vez mientras se ve, el aviso se reinicia
        <Toast key={newRole} onClose={closeRoleToast}>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-light text-link">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </span>
          <span className="text-sm font-medium text-gray-900">Tu rol ahora es {newRole}</span>
        </Toast>
      )}
    </SocketContext.Provider>
  )
}

// El socket conectado, o null si no hay sesión (o todavía no se conecta). Siempre revisa que no sea null antes de usarlo:
// useEffect(() => { if (!socket) return; socket.on(...); return () => socket.off(...) }, [socket])
// oxlint-disable-next-line react/only-export-components
export function useSocket() {
  return useContext(SocketContext)
}
