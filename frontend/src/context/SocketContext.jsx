import { createContext, useContext, useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { useAuth } from './AuthContext.jsx'

const SocketContext = createContext(null)

// Una sola conexión de Socket.IO para toda la app (notificaciones y, más adelante, el chat).
// - Solo se conecta cuando hay sesión (token + usuario ya validado con /auth/me).
// - Al cerrar sesión se desconecta; si cambia el token (otro inicio de sesión), se reconecta con el nuevo.
// - El servidor revisa el token (auth.token) antes de aceptar la conexión.
// Va dentro de AuthProvider (main.jsx) porque necesita la sesión.
export function SocketProvider({ children }) {
  const { token, user } = useAuth()
  const userId = user?.id // solo el id: editar el perfil no debe reconectar
  const [socket, setSocket] = useState(null)

  useEffect(() => {
    if (!token || !userId) return

    const connection = io(import.meta.env.VITE_SOCKET_URL, { auth: { token } })
    // Se comparte cuando el servidor acepta la conexión (en las reconexiones es el mismo objeto: no re-renderiza)
    connection.on('connect', () => setSocket(connection))
    connection.on('connect_error', (error) => {
      // "No autorizado": el token ya no sirve. La próxima petición a la API recibirá 401 y cerrará la sesión.
      console.warn('Socket.IO no se pudo conectar:', error.message)
    })

    return () => {
      connection.disconnect()
      setSocket(null)
    }
  }, [token, userId])

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>
}

// El socket conectado, o null si no hay sesión (o todavía no se conecta). Siempre revisa que no sea null antes de usarlo:
// useEffect(() => { if (!socket) return; socket.on(...); return () => socket.off(...) }, [socket])
// oxlint-disable-next-line react/only-export-components
export function useSocket() {
  return useContext(SocketContext)
}
