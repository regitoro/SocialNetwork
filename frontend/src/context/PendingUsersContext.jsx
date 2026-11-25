import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as adminApi from '../api/admin.js'
import { ADMIN_EVENTS } from '../constants/admin.js'
import { ROLES } from '../constants/roles.js'
import { useAuth } from './AuthContext.jsx'
import { useSocket } from './SocketContext.jsx'

const PendingUsersContext = createContext(null)

// Cuentas que esperan aprobación, compartidas por el menú ("Panel de administración", sumadas a los reportes) y la
// pestaña "Usuarios" del panel. Solo se carga para un Administrador (los demás siempre ven 0).
// Se actualiza en tiempo real con users:pending-count (alguien se registró, o otro administrador aprobó o rechazó
// una cuenta). Mismo patrón que ReportsContext. Se monta en MainLayout.
export function PendingUsersProvider({ children }) {
  const { user } = useAuth()
  const socket = useSocket()
  const isAdmin = user.role === ROLES.ADMINISTRADOR
  const [pendingCount, setPendingCount] = useState(0)

  // Si falla se deja el valor que había (el contador no es crítico)
  const refresh = useCallback(() => adminApi.getPendingUsersCount().then(setPendingCount, () => {}), [])

  useEffect(() => {
    if (isAdmin) refresh()
  }, [isAdmin, refresh])

  useEffect(() => {
    if (!socket || !isAdmin) return
    const handleCount = ({ pending_count }) => setPendingCount(pending_count)
    socket.on(ADMIN_EVENTS.PENDING_USERS, handleCount)
    socket.io.on('reconnect', refresh) // por si alguien se registró mientras no había conexión
    return () => {
      socket.off(ADMIN_EVENTS.PENDING_USERS, handleCount)
      socket.io.off('reconnect', refresh)
    }
  }, [socket, isAdmin, refresh])

  const value = useMemo(() => ({ pendingCount: isAdmin ? pendingCount : 0, refresh }), [isAdmin, pendingCount, refresh])
  return <PendingUsersContext.Provider value={value}>{children}</PendingUsersContext.Provider>
}

// const { pendingCount, refresh } = usePendingUsers()
// oxlint-disable-next-line react/only-export-components
export function usePendingUsers() {
  const context = useContext(PendingUsersContext)
  if (!context) {
    throw new Error('usePendingUsers debe usarse dentro de <PendingUsersProvider>')
  }
  return context
}
