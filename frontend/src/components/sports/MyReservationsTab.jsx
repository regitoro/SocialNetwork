import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import * as sportsApi from '../../api/sports.js'
import { getErrorMessage } from '../../api/axios.js'
import { MAX_PENDING_PER_USER, RESERVATION_STATUS, RESERVATION_STATUS_DISPLAY } from '../../constants/sports.js'
import { today } from '../../utils/calendarDates.js'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import FeedbackToast from '../ui/FeedbackToast.jsx'
import ReservationDetailModal from './ReservationDetailModal.jsx'
import ReservationItem from './ReservationItem.jsx'
import { SECONDARY_BUTTON, chipClass } from './styles.js'
import DelayedSkeleton from '../ui/DelayedSkeleton.jsx'

const STATUS_FILTERS = [{ value: '', label: 'Todos' }, ...Object.entries(RESERVATION_STATUS_DISPLAY).map(([value, d]) => ({ value, label: d.label }))]

// Pestaña "Mis apartados": tus solicitudes con su estado (Pendiente, Aprobado, Rechazado con el motivo, Cancelado)
// y "Cancelar" cuando se puede (can_cancel, lo calcula el backend: pendiente o aprobado y antes de que empiece).
// Al tocar una se abre su detalle (ReservationDetailModal).
function MyReservationsTab() {
  const [status, setStatus] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [loaded, setLoaded] = useState({ key: null, list: null, error: '' })
  const [cancelling, setCancelling] = useState(null)
  const [detailId, setDetailId] = useState(null)
  const [toast, setToast] = useState(null)
  const closeToast = useCallback(() => setToast(null), [])

  const requestKey = `${status}|${reloadKey}`
  useEffect(() => {
    let cancelled = false
    sportsApi.getMyReservations({ status }).then(
      (list) => !cancelled && setLoaded({ key: requestKey, list, error: '' }),
      (err) => !cancelled && setLoaded((prev) => ({ ...prev, key: requestKey, error: getErrorMessage(err) })),
    )
    return () => {
      cancelled = true
    }
  }, [status, requestKey])

  const loading = loaded.key !== requestKey
  const list = loaded.list ?? []
  // Mismo criterio que el backend: las pendientes de días que ya pasaron no cuentan para el límite
  const pendingCount = list.filter((r) => r.status === RESERVATION_STATUS.PENDING && r.date >= today()).length

  // Se reemplaza solo esa fila (con el filtro "Pendiente", la cancelada desaparece al recargar)
  const replace = (updated) =>
    setLoaded((prev) => ({ ...prev, list: prev.list.map((r) => (r.id === updated.id ? updated : r)) }))

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Filtrar por estado" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {STATUS_FILTERS.map((option) => (
          <button key={option.value} type="button" aria-pressed={status === option.value} onClick={() => setStatus(option.value)} className={chipClass(status === option.value)}>
            {option.label}
          </button>
        ))}
      </div>
      {!status && loaded.list && (
        <p className="text-sm text-gray-500">
          Tienes {pendingCount} de {MAX_PENDING_PER_USER} solicitudes pendientes permitidas.
        </p>
      )}

      {loaded.error && !loading ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-red-500/10 p-4 text-sm text-red-700">
          <span>No se pudieron cargar tus apartados. {loaded.error}</span>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="flex shrink-0 items-center gap-1.5 font-semibold hover:underline">
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      ) : !loaded.list ? (
        <DelayedSkeleton>
          <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-gray-200" aria-label="Cargando" />
        </DelayedSkeleton>
      ) : list.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface px-4 py-8 text-center text-sm text-gray-500 motion-safe:animate-fade-in">
          {status ? 'No tienes apartados con este estado.' : 'Todavía no has apartado ninguna cancha. Elige una hora libre en la pestaña Canchas.'}
        </p>
      ) : (
        <ul className={`space-y-3 transition-opacity motion-safe:animate-fade-in ${loading ? 'opacity-60 delay-150' : ''}`} aria-busy={loading}>
          {list.map((reservation) => (
            <ReservationItem
              key={reservation.id}
              reservation={reservation}
              onOpen={(r) => setDetailId(r.id)}
              actions={
                reservation.can_cancel && (
                  <button type="button" onClick={() => setCancelling(reservation)} className={SECONDARY_BUTTON}>
                    <X className="size-4" aria-hidden="true" />
                    Cancelar
                  </button>
                )
              }
            />
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(cancelling)}
        title="¿Cancelar este apartado?"
        message={cancelling ? `${cancelling.court?.name}, de ${cancelling.start_time} a ${cancelling.end_time}. El horario quedará libre para otros.` : ''}
        confirmLabel="Cancelar apartado"
        loadingLabel="Cancelando..."
        cancelLabel="Volver"
        onConfirm={async () => {
          replace(await sportsApi.cancelReservation(cancelling.id))
          setToast({ id: Date.now(), text: 'Apartado cancelado' })
        }}
        onClose={() => setCancelling(null)}
      />
      {/* Al cancelar desde el detalle, la lista se vuelve a pedir */}
      <ReservationDetailModal reservationId={detailId} onClose={() => setDetailId(null)} onChanged={() => setReloadKey((k) => k + 1)} />
      {toast && <FeedbackToast key={toast.id} text={toast.text} onClose={closeToast} />}
    </div>
  )
}

export default MyReservationsTab
