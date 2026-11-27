import { useCallback, useEffect, useState } from 'react'
import { FileText, Flag, MessageCircle, RefreshCw, UserCheck, UserPlus, UserX, Users } from 'lucide-react'
import * as adminApi from '../../api/admin.js'
import { getErrorMessage } from '../../api/axios.js'
import { useReports } from '../../context/ReportsContext.jsx'
import StatCard from '../ui/StatCard.jsx'

// Pestaña "Resumen" del panel: tarjetas con los totales y el desglose de usuarios por rol.
// Se piden las estadísticas al montarla (el panel la monta la primera vez que se abre).
function StatsTab() {
  const [stats, setStats] = useState(null)
  // Reportes pendientes: del contexto (en tiempo real), no de la foto de las estadísticas
  const { pendingCount } = useReports()
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      setStats(await adminApi.getStats())
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }, [])

  useEffect(() => {
    // Primera carga: el estado se actualiza cuando responde la API (no durante el efecto)
    let cancelled = false
    adminApi.getStats().then(
      (data) => !cancelled && setStats(data),
      (err) => !cancelled && setError(getErrorMessage(err)),
    )
    return () => {
      cancelled = true
    }
  }, [])

  if (error) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-6 text-center">
        <p className="text-sm text-red-700">No se pudieron cargar las estadísticas. {error}</p>
        <button
          type="button"
          onClick={load}
          className="flex items-center gap-2 rounded-lg bg-surface px-4 py-2 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-100"
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Reintentar
        </button>
      </div>
    )
  }

  if (!stats) return <StatsSkeleton />

  const { users, posts, messages } = stats
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard icon={Users} label="Usuarios" value={users.total} detail={`+${users.new_last_7_days} en los últimos 7 días`} />
        <StatCard icon={UserCheck} label="Cuentas activas" value={users.active} tone="green" />
        <StatCard icon={UserX} label="Cuentas suspendidas" value={users.suspended} tone="red" />
        <StatCard icon={UserPlus} label="Pendientes de aprobación" value={users.pending_approval} tone="amber" />
        <StatCard icon={FileText} label="Publicaciones" value={posts.total} detail={`+${posts.last_7_days} en los últimos 7 días`} />
        <StatCard icon={MessageCircle} label="Mensajes de chat" value={messages.total} tone="amber" />
        <StatCard
          icon={Flag}
          label="Reportes pendientes"
          value={pendingCount}
          tone={pendingCount > 0 ? 'red' : 'green'}
          detail={pendingCount > 0 ? 'Revísalos en la pestaña Reportes' : 'Todo al día'}
        />
      </div>

      <RoleBreakdown byRole={users.by_role} total={users.total} />
    </div>
  )
}

// Usuarios por rol: barra proporcional al total, con cuántos de ese rol están activos
function RoleBreakdown({ byRole, total }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-surface p-4 shadow-sm">
      <h2 className="mb-4 font-semibold text-gray-900">Usuarios por rol</h2>
      <ul className="space-y-4">
        {byRole.map((row) => {
          const percent = total > 0 ? Math.round((row.total / total) * 100) : 0
          return (
            <li key={row.role}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium text-gray-800">{row.role}</span>
                <span className="text-gray-600 tabular-nums">
                  {row.total} <span className="text-gray-400">({percent}%)</span>
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
                <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
              </div>
              <p className="mt-1 text-xs text-gray-500">
                {row.active} activos · {row.total - row.active} suspendidos
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function StatsSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="flex animate-pulse gap-3 rounded-xl border border-gray-200 bg-surface p-4">
            <div className="size-10 rounded-lg bg-gray-200" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-24 rounded bg-gray-200" />
              <div className="h-6 w-12 rounded bg-gray-200" />
            </div>
          </div>
        ))}
      </div>
      <div className="h-56 animate-pulse rounded-xl border border-gray-200 bg-surface" />
    </div>
  )
}

export default StatsTab
