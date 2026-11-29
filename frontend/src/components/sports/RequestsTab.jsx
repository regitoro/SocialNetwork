import { useCallback, useId, useState } from 'react'
import { Check, Loader2, RefreshCw, X } from 'lucide-react'
import * as sportsApi from '../../api/sports.js'
import { getErrorMessage } from '../../api/axios.js'
import { useSports } from '../../context/SportsContext.jsx'
import { REQUESTS_PAGE_SIZE, RESERVATION_STATUS } from '../../constants/sports.js'
import { useCourts } from '../../hooks/useCourts.js'
import { usePageQuery } from '../../hooks/usePageQuery.js'
import FeedbackToast from '../ui/FeedbackToast.jsx'
import Pagination from '../ui/Pagination.jsx'
import CourtsManager from './CourtsManager.jsx'
import ReasonDialog from './ReasonDialog.jsx'
import ReservationDetailModal from './ReservationDetailModal.jsx'
import ReservationItem from './ReservationItem.jsx'
import { INPUT_CLASS, LABEL_CLASS, PRIMARY_BUTTON, SECONDARY_BUTTON } from './styles.js'
import DelayedSkeleton from '../ui/DelayedSkeleton.jsx'
import { displayName } from '../../utils/username.js'

// Pestaña "Solicitudes" (solo Administrador y Administrativo): las solicitudes pendientes, filtrables por cancha,
// con Aprobar y Rechazar (pide el motivo). Al aprobar, el backend rechaza solas las que chocaban, por eso la lista
// se recarga después de cada acción. Si al aprobar responde 409 (otro responsable aprobó un horario que choca),
// se muestra el mensaje y también se recarga. Al tocar una se abre su detalle (con las otras pendientes que chocan).
// Debajo, la gestión de canchas.
function RequestsTab() {
  const { pendingCount, refresh: refreshCount } = useSports()
  const { courts, setCourts } = useCourts({ includeInactive: true })
  const [courtId, setCourtId] = useState('')
  const [page, setPage] = useState(1)
  const [approvingId, setApprovingId] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [detailId, setDetailId] = useState(null)
  const [toast, setToast] = useState(null)
  const closeToast = useCallback(() => setToast(null), [])
  const filterId = useId()

  const { data, loading, error, retry } = usePageQuery(sportsApi.getReservations, {
    status: RESERVATION_STATUS.PENDING,
    court_id: courtId,
    page,
    limit: REQUESTS_PAGE_SIZE,
  })
  const reservations = data?.reservations ?? []
  // Llegaron solicitudes nuevas mientras ves la lista (el contador se actualiza por socket)
  const hasNew = !courtId && data && !loading && pendingCount > data.total

  // Después de una acción: si la página quedó vacía se regresa a la anterior; si no, se vuelve a pedir
  const reload = () => {
    if (reservations.length === 1 && page > 1) setPage(page - 1)
    else retry()
    refreshCount()
  }

  const approve = async (reservation) => {
    setApprovingId(reservation.id)
    try {
      await sportsApi.approveReservation(reservation.id)
      setToast({ id: Date.now(), tone: 'success', text: 'Solicitud aprobada. Las que chocaban se rechazaron solas.' })
    } catch (err) {
      setToast({ id: Date.now(), tone: 'error', text: getErrorMessage(err) })
    } finally {
      setApprovingId(null)
      reload()
    }
  }

  return (
    <div className="space-y-8">
      <section aria-labelledby="pending-requests" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h2 id="pending-requests" className="text-lg font-semibold text-gray-900">
            Solicitudes pendientes {data && <span className="text-sm font-normal text-gray-500">({data.total})</span>}
          </h2>
          <div className="sm:w-64">
            <label htmlFor={filterId} className={LABEL_CLASS}>
              Cancha
            </label>
            <select
              id={filterId}
              value={courtId}
              onChange={(e) => {
                setCourtId(e.target.value)
                setPage(1)
              }}
              className={INPUT_CLASS}
            >
              <option value="">Todas las canchas</option>
              {courts.map((court) => (
                <option key={court.id} value={court.id}>
                  {court.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasNew && (
          <button type="button" onClick={retry} className={SECONDARY_BUTTON}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Hay solicitudes nuevas · Mostrar
          </button>
        )}

        {error ? (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-red-500/10 p-4 text-sm text-red-700">
            <span>No se pudieron cargar las solicitudes. {error}</span>
            <button type="button" onClick={retry} className="flex shrink-0 items-center gap-1.5 font-semibold hover:underline">
              <RefreshCw className="size-4" aria-hidden="true" />
              Reintentar
            </button>
          </div>
        ) : !data ? (
          <DelayedSkeleton>
          <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-gray-200" aria-label="Cargando" />
        </DelayedSkeleton>
        ) : reservations.length === 0 ? (
          <p className="rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface px-4 py-8 text-center text-sm text-gray-500 motion-safe:animate-fade-in">
            No hay solicitudes pendientes.
          </p>
        ) : (
          <ul className={`space-y-3 transition-opacity motion-safe:animate-fade-in ${loading ? 'opacity-60 delay-150' : ''}`} aria-busy={loading}>
            {reservations.map((reservation) => {
              const busy = approvingId === reservation.id
              return (
                <ReservationItem
                  key={reservation.id}
                  reservation={reservation}
                  showUser
                  onOpen={(r) => setDetailId(r.id)}
                  actions={
                    <>
                      <button type="button" onClick={() => approve(reservation)} disabled={approvingId !== null} className={PRIMARY_BUTTON}>
                        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
                        Aprobar
                      </button>
                      <button type="button" onClick={() => setRejecting(reservation)} disabled={approvingId !== null} className={SECONDARY_BUTTON}>
                        <X className="size-4" aria-hidden="true" />
                        Rechazar
                      </button>
                    </>
                  }
                />
              )
            })}
          </ul>
        )}
        {data && <Pagination page={page} totalPages={data.total_pages} onChange={setPage} disabled={loading} />}
      </section>

      <CourtsManager courts={courts} setCourts={setCourts} />

      <ReasonDialog
        open={Boolean(rejecting)}
        title="Rechazar solicitud"
        message={rejecting ? `${rejecting.court?.name}, ${rejecting.start_time}–${rejecting.end_time}, de ${displayName(rejecting.user)}.` : ''}
        label="Motivo del rechazo"
        confirmLabel="Rechazar"
        onConfirm={async (reason) => {
          await sportsApi.rejectReservation(rejecting.id, reason)
          setToast({ id: Date.now(), tone: 'success', text: 'Solicitud rechazada' })
          reload()
        }}
        onClose={() => setRejecting(null)}
      />
      {/* Detalle con las que chocan, Aprobar, Rechazar y Cancelar; después de una acción, la lista se recarga */}
      <ReservationDetailModal reservationId={detailId} onClose={() => setDetailId(null)} onChanged={reload} />
      {toast && <FeedbackToast key={toast.id} tone={toast.tone} text={toast.text} onClose={closeToast} />}
    </div>
  )
}

export default RequestsTab
