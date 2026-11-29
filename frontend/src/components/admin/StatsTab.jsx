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
      <div role="alert" className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-surface p-6 text-center">
        <p className="text-sm text-red-700">No se pudieron cargar las estadísticas. {error}</p>
        <button
          type="button"
          onClick={load}
          className="flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] bg-white/[0.06] px-3 text-[13px] font-semibold text-gray-900 transition-colors hover:bg-white/[0.1]"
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
    <div className="space-y-4">
      {/* Métricas principales: número grande y su variación de los últimos 7 días */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon={Users} label="Usuarios" value={users.total} trend={users.new_last_7_days} trendLabel="en los últimos 7 días" />
        <StatCard icon={FileText} label="Publicaciones" value={posts.total} trend={posts.last_7_days} trendLabel="en los últimos 7 días" />
        <StatCard
          icon={Flag}
          label="Reportes pendientes"
          value={pendingCount}
          tone={pendingCount > 0 ? 'red' : 'green'}
          detail={pendingCount > 0 ? 'Revísalos en la pestaña Reportes' : 'Todo al día'}
        />
        <StatCard
          icon={UserPlus}
          label="Pendientes de aprobación"
          value={users.pending_approval}
          tone="amber"
          detail={users.pending_approval > 0 ? 'Apruébalas en la pestaña Usuarios' : 'No hay cuentas por aprobar'}
        />
      </div>

      {/* Bento: usuarios por rol (ancho) y el estado de las cuentas */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <RoleBreakdown byRole={users.by_role} total={users.total} />
        <AccountsCard users={users} messages={messages} />
      </div>
    </div>
  )
}

// Estado de las cuentas y actividad del chat, como filas con su número
function AccountsCard({ users, messages }) {
  const rows = [
    { icon: UserCheck, label: 'Cuentas activas', value: users.active, tone: 'text-green-700' },
    { icon: UserX, label: 'Cuentas suspendidas', value: users.suspended, tone: users.suspended > 0 ? 'text-red-700' : 'text-gray-500' },
    { icon: MessageCircle, label: 'Mensajes de chat', value: messages.total, tone: 'text-gray-500' },
  ]
  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <h2 className="mb-3 text-[15px] font-semibold tracking-title text-gray-950">Cuentas y actividad</h2>
      <ul className="divide-y divide-white/[0.06]">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-3 py-3">
            <row.icon className={`size-4 shrink-0 ${row.tone}`} aria-hidden="true" />
            <span className="flex-1 text-sm text-gray-700">{row.label}</span>
            <span className="text-lg font-semibold text-gray-950 tabular-nums">{new Intl.NumberFormat('es-MX').format(row.value)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Usuarios por rol: barra proporcional al total, con cuántos de ese rol están activos
function RoleBreakdown({ byRole, total }) {
  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <h2 className="mb-4 text-[15px] font-semibold tracking-title text-gray-950">Usuarios por rol</h2>
      <ul className="space-y-4">
        {byRole.map((row) => {
          const percent = total > 0 ? Math.round((row.total / total) * 100) : 0
          return (
            <li key={row.role}>
              <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium text-gray-800">{row.role}</span>
                <span className="text-gray-600 tabular-nums">
                  {row.total} <span className="text-gray-500">({percent}%)</span>
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
                <div className="h-full rounded-full accent-fill" style={{ width: `${percent}%` }} />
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
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex animate-pulse gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4">
            <div className="size-10 rounded-lg bg-gray-200" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-24 rounded bg-gray-200" />
              <div className="h-6 w-12 rounded bg-gray-200" />
            </div>
          </div>
        ))}
      </div>
      <div className="h-56 animate-pulse rounded-[var(--radius-card)] border border-line bg-surface" />
    </div>
  )
}

export default StatsTab
