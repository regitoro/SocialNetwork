import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as sportsApi from '../api/sports.js'
import { SPORTS_EVENTS } from '../constants/sports.js'
import { canManageSports } from '../utils/permissions.js'
import { useAuth } from './AuthContext.jsx'
import { useSocket } from './SocketContext.jsx'

const SportsContext = createContext(null)

// Solicitudes de canchas pendientes, compartidas por el menú ("Deportes") y la pestaña "Solicitudes".
// Solo se carga para Administrador y Administrativo (los demás siempre ven 0).
// Se actualiza en tiempo real con reservations:pending-count: el backend lo manda al crear una solicitud (junto con
// la notificación court_request) y al aprobarla, rechazarla o cancelarla. Mismo patrón que PendingUsersContext.
// Se monta en MainLayout.
export function SportsProvider({ children }) {
  const { user } = useAuth()
  const socket = useSocket()
  const isManager = canManageSports(user)
  const [pendingCount, setPendingCount] = useState(0)

  // Si falla se deja el valor que había (el contador no es crítico)
  const refresh = useCallback(() => sportsApi.getPendingReservationsCount().then(setPendingCount, () => {}), [])

  useEffect(() => {
    if (isManager) refresh()
  }, [isManager, refresh])

  useEffect(() => {
    if (!socket || !isManager) return
    const handleCount = ({ pending_count }) => setPendingCount(pending_count)
    socket.on(SPORTS_EVENTS.PENDING_COUNT, handleCount)
    socket.io.on('reconnect', refresh) // por si llegaron solicitudes mientras no había conexión
    return () => {
      socket.off(SPORTS_EVENTS.PENDING_COUNT, handleCount)
      socket.io.off('reconnect', refresh)
    }
  }, [socket, isManager, refresh])

  const value = useMemo(() => ({ pendingCount: isManager ? pendingCount : 0, refresh }), [isManager, pendingCount, refresh])
  return <SportsContext.Provider value={value}>{children}</SportsContext.Provider>
}

// const { pendingCount, refresh } = useSports()
// oxlint-disable-next-line react/only-export-components
export function useSports() {
  const context = useContext(SportsContext)
  if (!context) {
    throw new Error('useSports debe usarse dentro de <SportsProvider>')
  }
  return context
}
