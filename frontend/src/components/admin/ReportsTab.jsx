import { useCallback, useState } from 'react'
import { Flag, RefreshCw } from 'lucide-react'
import * as adminApi from '../../api/admin.js'
import { useReports } from '../../context/ReportsContext.jsx'
import { usePageQuery } from '../../hooks/usePageQuery.js'
import {
  CATEGORY_OPTIONS,
  REPORTS_PAGE_SIZE,
  REPORT_ACTIONS,
  REPORT_STATUS,
  STATUS_OPTIONS,
  TARGET_OPTIONS,
} from '../../constants/reports.js'
import { formatDateTime, timeAgo } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'
import FeedbackToast from '../ui/FeedbackToast.jsx'
import Pagination from '../ui/Pagination.jsx'
import { CategoryBadge, DeletedBadge, ReportStatusBadge, SameTargetBadge, TargetTypeLabel } from './ReportBadges.jsx'
import ReportDetail from './ReportDetail.jsx'
import { displayName } from '../../utils/username.js'

const SUCCESS_MESSAGES = {
  [REPORT_ACTIONS.DISMISS]: 'Reporte descartado',
  [REPORT_ACTIONS.REVIEW]: 'Reporte marcado como revisado',
  [REPORT_ACTIONS.DELETE_CONTENT]: 'Contenido eliminado',
  [REPORT_ACTIONS.SUSPEND_USER]: 'Usuario suspendido',
  [REPORT_ACTIONS.WARN]: 'Advertencia enviada',
}

const SELECT_CLASS =
  'rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-gray-800 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none'

// Pestaña "Reportes" del panel: filtros (estado, tipo, categoría), tarjetas con paginación y el panel de detalle.
function ReportsTab() {
  const { pendingCount, setPendingCount } = useReports()
  const [status, setStatus] = useState(REPORT_STATUS.PENDING)
  const [type, setType] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState(null) // reporte abierto en el panel de detalle
  const [toast, setToast] = useState(null)
  const closeToast = useCallback(() => setToast(null), [])

  const { data, loading, error, retry, updateData } = usePageQuery(adminApi.getReports, {
    status,
    type,
    category,
    page,
    limit: REPORTS_PAGE_SIZE,
  })

  // Cambiar un filtro vuelve a la página 1
  const changeFilter = (setter) => (event) => {
    setter(event.target.value)
    setPage(1)
  }

  // Después de una acción: se resolvieron TODOS los pendientes del mismo contenido.
  // Se quitan de la lista al instante (sin recargar la página); si la página quedó con huecos, se vuelve a pedir
  // en segundo plano para rellenarla (la lista actual se sigue viendo mientras llega).
  const handleResolved = ({ report, resolved_count, pending_count }, action) => {
    setSelected(null)
    setPendingCount(pending_count)
    const extra = resolved_count > 1 ? ` (${resolved_count} reportes resueltos)` : ''
    setToast({ id: Date.now(), text: `${SUCCESS_MESSAGES[action]}${extra}` })

    const sameTarget = (r) => r.target_type === report.target_type && r.target_id === report.target_id
    const remaining = data.reports.filter((r) => !sameTarget(r))
    updateData((prev) => ({
      ...prev,
      reports: prev.reports.filter((r) => !sameTarget(r)),
      total: Math.max(0, prev.total - (prev.reports.length - remaining.length)),
    }))
    if (remaining.length === 0 && page > 1) setPage(page - 1)
    else if (remaining.length === 0 || data.total_pages > data.page) retry()
  }

  const reports = data?.reports ?? []
  // Llegaron reportes nuevos mientras ves la lista de pendientes sin filtros
  const hasNew = status === REPORT_STATUS.PENDING && !type && !category && data && !loading && pendingCount > data.total

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <select value={status} onChange={changeFilter(setStatus)} aria-label="Filtrar por estado" className={SELECT_CLASS}>
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select value={type} onChange={changeFilter(setType)} aria-label="Filtrar por tipo" className={SELECT_CLASS}>
          <option value="">Todos los tipos</option>
          {TARGET_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select value={category} onChange={changeFilter(setCategory)} aria-label="Filtrar por categoría" className={SELECT_CLASS}>
          <option value="">Todas las categorías</option>
          {CATEGORY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {data && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-gray-600" aria-live="polite">
            {data.total === 1 ? '1 reporte' : `${data.total} reportes`}
            {loading && <span className="text-gray-400"> · Cargando...</span>}
          </p>
          <button
            type="button"
            onClick={retry}
            disabled={loading}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50 ${
              hasNew ? 'bg-primary text-white hover:brightness-110' : 'text-gray-600 hover:bg-white/[0.06]'
            }`}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            {hasNew ? 'Hay reportes nuevos · Mostrar' : 'Actualizar'}
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-surface p-6 text-center">
          <p className="text-sm text-red-700">No se pudieron cargar los reportes. {error}</p>
          <button
            type="button"
            onClick={retry}
            className="flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] bg-white/[0.06] px-3 text-[13px] font-semibold text-gray-900 transition-colors hover:bg-white/[0.1]"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {!data && !error && <ReportsSkeleton />}

      {data && !error && reports.length === 0 && (
        <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center">
          <Flag className="size-10 accent-solid" aria-hidden="true" />
          <p className="mt-3 font-semibold text-gray-900">
            {status === REPORT_STATUS.PENDING && !type && !category ? 'No hay reportes pendientes' : 'No hay reportes'}
          </p>
          <p className="mt-1 text-sm text-gray-500">
            {status === REPORT_STATUS.PENDING ? 'Todo está al día.' : 'Prueba cambiando los filtros.'}
          </p>
        </div>
      )}

      {data && !error && reports.length > 0 && (
        <ul className={`grid gap-3 transition-opacity md:grid-cols-2 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          {reports.map((report) => (
            <ReportCard key={report.id} report={report} onOpen={() => setSelected(report)} />
          ))}
        </ul>
      )}

      {data && !error && (
        <Pagination page={data.page} totalPages={data.total_pages} onChange={setPage} disabled={loading} />
      )}

      {selected && <ReportDetail report={selected} onClose={() => setSelected(null)} onResolved={handleResolved} />}

      {toast && <FeedbackToast key={toast.id} text={toast.text} onClose={closeToast} />}
    </div>
  )
}

// Tarjeta de la lista. Toda la tarjeta es un botón que abre el detalle.
function ReportCard({ report, onOpen }) {
  const { reporter, reported_user: reported } = report
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex h-full w-full flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-left transition-colors hover:border-primary/40 hover:bg-white/[0.04]"
      >
        <div className="flex w-full flex-wrap items-center gap-2">
          <CategoryBadge category={report.category} />
          <TargetTypeLabel type={report.target_type} />
          <SameTargetBadge count={report.same_target_count} />
          {!report.target_exists && <DeletedBadge />}
          {report.status !== REPORT_STATUS.PENDING && <ReportStatusBadge status={report.status} />}
          <time
            dateTime={report.created_at}
            title={formatDateTime(report.created_at)}
            className="ml-auto text-xs text-gray-500"
          >
            {timeAgo(report.created_at)}
          </time>
        </div>

        <p className="line-clamp-3 w-full text-sm break-words whitespace-pre-wrap text-gray-800">
          {report.target_snapshot || <span className="text-gray-400 italic">Sin texto</span>}
        </p>

        <div className="mt-auto flex w-full flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
          <PersonLine label="Reportó" user={reporter} />
          <PersonLine label="Autor" user={reported} />
        </div>
      </button>
    </li>
  )
}

function PersonLine({ label, user }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {label}:
      {user ? (
        <>
          <Avatar name={user.full_name || user.username} src={user.avatar_url} size="xs" />
          <span className="truncate font-medium text-gray-700">{displayName(user)}</span>
        </>
      ) : (
        <span className="italic">cuenta eliminada</span>
      )}
    </span>
  )
}

function ReportsSkeleton() {
  return (
    <ul aria-hidden="true" className="grid gap-3 md:grid-cols-2">
      {Array.from({ length: 4 }, (_, index) => (
        <li key={index} className="animate-pulse space-y-3 rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <div className="flex gap-2">
            <div className="h-4 w-16 rounded-full bg-gray-200" />
            <div className="h-4 w-20 rounded-full bg-gray-200" />
          </div>
          <div className="h-3 w-full rounded bg-gray-200" />
          <div className="h-3 w-2/3 rounded bg-gray-200" />
        </li>
      ))}
    </ul>
  )
}

export default ReportsTab
