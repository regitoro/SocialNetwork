import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as friendsApi from '../api/friends.js'
import { NOTIFICATION_EVENTS, NOTIFICATION_TYPES } from '../constants/notifications.js'
import { useSocket } from './SocketContext.jsx'

// Notificaciones que cambian las solicitudes pendientes: te enviaron una, o se aceptó una (aceptación automática)
const FRIEND_NOTIFICATION_TYPES = [NOTIFICATION_TYPES.FRIEND_REQUEST, NOTIFICATION_TYPES.FRIEND_ACCEPTED]

const FriendRequestsContext = createContext(null)

// Contador de solicitudes de amistad recibidas sin leer, compartido por el menú y la página /amigos.
// Se monta dentro de MainLayout (solo existe con sesión), así se carga al iniciar sesión.
export function FriendRequestsProvider({ children }) {
  const socket = useSocket()
  const [unreadCount, setUnreadCount] = useState(0)

  // Pide el número real al backend. Si falla, se deja el valor que había (el contador no es crítico).
  const refreshUnreadCount = useCallback(() => {
    return friendsApi.getUnreadRequestsCount().then(setUnreadCount, () => {})
  }, [])

  useEffect(() => {
    refreshUnreadCount()
  }, [refreshUnreadCount])

  // En tiempo real: se vuelve a pedir el número cuando llega un aviso de amistad, o cuando se quita uno
  // (ej. te cancelaron una solicitud). notification:removed no trae el tipo, así que se pide en cualquier caso.
  useEffect(() => {
    if (!socket) return
    const handleNew = ({ notification }) => {
      if (FRIEND_NOTIFICATION_TYPES.includes(notification.type)) refreshUnreadCount()
    }
    socket.on(NOTIFICATION_EVENTS.NEW, handleNew)
    socket.on(NOTIFICATION_EVENTS.REMOVED, refreshUnreadCount)
    return () => {
      socket.off(NOTIFICATION_EVENTS.NEW, handleNew)
      socket.off(NOTIFICATION_EVENTS.REMOVED, refreshUnreadCount)
    }
  }, [socket, refreshUnreadCount])

  const value = useMemo(() => ({ unreadCount, refreshUnreadCount }), [unreadCount, refreshUnreadCount])
  return <FriendRequestsContext.Provider value={value}>{children}</FriendRequestsContext.Provider>
}

// const { unreadCount, refreshUnreadCount } = useFriendRequests()
// oxlint-disable-next-line react/only-export-components
export function useFriendRequests() {
  const context = useContext(FriendRequestsContext)
  if (!context) {
    throw new Error('useFriendRequests debe usarse dentro de <FriendRequestsProvider>')
  }
  return context
}
