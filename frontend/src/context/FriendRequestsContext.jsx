import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as friendsApi from '../api/friends.js'

const FriendRequestsContext = createContext(null)

// Contador de solicitudes de amistad recibidas sin leer, compartido por el menú y la página /amigos.
// Se monta dentro de MainLayout (solo existe con sesión), así se carga al iniciar sesión.
export function FriendRequestsProvider({ children }) {
  const [unreadCount, setUnreadCount] = useState(0)

  // Pide el número real al backend. Si falla, se deja el valor que había (el contador no es crítico).
  const refreshUnreadCount = useCallback(() => {
    return friendsApi.getUnreadRequestsCount().then(setUnreadCount, () => {})
  }, [])

  useEffect(() => {
    refreshUnreadCount()
  }, [refreshUnreadCount])

  // TODO: con Socket.IO, escuchar la notificación friend_request y llamar a refreshUnreadCount en tiempo real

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
