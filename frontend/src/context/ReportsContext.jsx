import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as adminApi from '../api/admin.js'
import { REPORT_EVENTS } from '../constants/reports.js'
import { ROLES } from '../constants/roles.js'
import { useAuth } from './AuthContext.jsx'
import { useSocket } from './SocketContext.jsx'

const ReportsContext = createContext(null)

// Número de reportes pendientes, compartido por el menú ("Panel de administración"), la pestaña "Reportes"
// y la tarjeta del "Resumen". Solo se carga para un Administrador (los demás siempre ven 0).
// Se actualiza en tiempo real: report:new (alguien reportó algo) y report:count (se resolvieron reportes,
// también desde otra pestaña u otro administrador). Se monta en MainLayout (solo existe con sesión).
export function ReportsProvider({ children }) {
  const { user } = useAuth()
  const socket = useSocket()
  const isAdmin = user.role === ROLES.ADMINISTRADOR
  const [pendingCount, setPendingCount] = useState(0)

  // Si falla se deja el valor que había (el contador no es crítico)
  const refreshPendingCount = useCallback(() => adminApi.getPendingReportsCount().then(setPendingCount, () => {}), [])

  // Al entrar (o si te hacen Administrador con la sesión abierta)
  useEffect(() => {
    if (isAdmin) refreshPendingCount()
  }, [isAdmin, refreshPendingCount])

  useEffect(() => {
    if (!socket || !isAdmin) return
    const handleCount = ({ pending_count }) => setPendingCount(pending_count)
    socket.on(REPORT_EVENTS.NEW, handleCount)
    socket.on(REPORT_EVENTS.COUNT, handleCount)
    socket.io.on('reconnect', refreshPendingCount) // por si llegaron reportes mientras no había conexión
    return () => {
      socket.off(REPORT_EVENTS.NEW, handleCount)
      socket.off(REPORT_EVENTS.COUNT, handleCount)
      socket.io.off('reconnect', refreshPendingCount)
    }
  }, [socket, isAdmin, refreshPendingCount])

  const value = useMemo(
    () => ({ pendingCount: isAdmin ? pendingCount : 0, setPendingCount }),
    [isAdmin, pendingCount],
  )
  return <ReportsContext.Provider value={value}>{children}</ReportsContext.Provider>
}

// const { pendingCount, setPendingCount } = useReports()
// oxlint-disable-next-line react/only-export-components
export function useReports() {
  const context = useContext(ReportsContext)
  if (!context) {
    throw new Error('useReports debe usarse dentro de <ReportsProvider>')
  }
  return context
}
