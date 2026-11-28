import { useEffect, useId, useState } from 'react'
import { Check, Clock, Loader2, MapPin, TriangleAlert, X } from 'lucide-react'
import * as sportsApi from '../../api/sports.js'
import { getErrorMessage } from '../../api/axios.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { RESERVATION_STATUS, getSport } from '../../constants/sports.js'
import { formatDateLabel } from '../../utils/calendarDates.js'
import { canManageSports } from '../../utils/permissions.js'
import { timeAgo } from '../../utils/timeAgo.js'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import Modal from '../ui/Modal.jsx'
import GameLink from './GameLink.jsx'
import ReasonDialog from './ReasonDialog.jsx'
import RequesterLink from './RequesterLink.jsx'
import ReservationStatusBadge from './ReservationStatusBadge.jsx'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './styles.js'
import { displayName } from '../../utils/username.js'

// Detalle de una solicitud de cancha (GET /sports/reservations/:id): cancha, fecha, horario y duración, propósito,
// estado, cuándo se pidió, el solicitante (enlace a su perfil), quién la revisó y cuándo, y el motivo si se rechazó o
// canceló. Los responsables ven además las OTRAS solicitudes pendientes que chocan (para decidir cuál aprobar; se
// puede saltar a cada una) y los botones Aprobar, Rechazar y Cancelar; el solicitante, Cancelar si aplica (can_cancel).
// <ReservationDetailModal reservationId={id} onClose={..} onChanged={() => recargar()} />  (id null = cerrado)
function ReservationDetailModal({ reservationId, ...props }) {
  // key: al abrir otra solicitud todo empieza de cero
  return reservationId ? <ReservationDetail key={reservationId} initialId={reservationId} {...props} /> : null
}

function ReservationDetail({ initialId, onClose, onChanged }) {
  const { user } = useAuth()
  const isManager = canManageSports(user)
  const [currentId, setCurrentId] = useState(initialId) // cambia al tocar una de las que chocan
  const [reloadKey, setReloadKey] = useState(0)
  const [loaded, setLoaded] = useState({ key: null, reservation: null, error: '' })
  const [mode, setMode] = useState('view') // view | reject | cancel
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const titleId = useId()

  const requestKey = `${currentId}|${reloadKey}`
  useEffect(() => {
    let cancelled = false
    sportsApi.getReservation(currentId).then(
      (reservation) => !cancelled && setLoaded({ key: requestKey, reservation, error: '' }),
      (err) => !cancelled && setLoaded({ key: requestKey, reservation: null, error: getErrorMessage(err) }),
    )
    return () => {
      cancelled = true
    }
  }, [currentId, requestKey])

  const loading = loaded.key !== requestKey
  const reservation = loaded.reservation
  const isOwn = reservation?.user?.id === user.id
  const isPending = reservation?.status === RESERVATION_STATUS.PENDING

  // Después de una acción: se vuelve a pedir el detalle y se avisa a la lista
  const afterAction = () => {
    setMode('view')
    setReloadKey((k) => k + 1)
    onChanged?.()
  }

  const approve = async () => {
    setBusy(true)
    setActionError('')
    try {
      await sportsApi.approveReservation(reservation.id)
    } catch (err) {
      setActionError(getErrorMessage(err)) // ej. 409: otro responsable aprobó un horario que choca
    } finally {
      setBusy(false)
      afterAction()
    }
  }

  if (mode === 'reject') {
    return (
      <ReasonDialog
        open
        title="Rechazar solicitud"
        message={`${reservation.court?.name}, ${reservation.start_time}–${reservation.end_time}, de ${displayName(reservation.user)}.`}
        label="Motivo del rechazo"
        confirmLabel="Rechazar"
        onConfirm={async (reason) => {
          await sportsApi.rejectReservation(reservation.id, reason)
          afterAction()
        }}
        onClose={() => setMode('view')}
      />
    )
  }
  if (mode === 'cancel') {
    // Un responsable que cancela el apartado de otra persona debe dar el motivo (lo verá en "Mis apartados")
    return isOwn ? (
      <ConfirmDialog
        open
        title="¿Cancelar este apartado?"
        message="El horario quedará libre para otros."
        confirmLabel="Cancelar apartado"
        loadingLabel="Cancelando..."
        cancelLabel="Volver"
        onConfirm={async () => {
          await sportsApi.cancelReservation(reservation.id)
          afterAction()
        }}
        onClose={() => setMode('view')}
      />
    ) : (
      <ReasonDialog
        open
        title="Cancelar apartado"
        message={`El apartado de ${displayName(reservation.user)} se cancelará y el horario quedará libre.`}
        label="Motivo de la cancelación"
        confirmLabel="Cancelar apartado"
        onConfirm={async (reason) => {
          await sportsApi.cancelReservation(reservation.id, reason)
          afterAction()
        }}
        onClose={() => setMode('view')}
      />
    )
  }

  const SportIcon = getSport(reservation?.court?.sport).icon
  const canAct = reservation && !loading && !busy

  return (
    <Modal open onClose={onClose} closeDisabled={busy} labelledBy={titleId}>
      <div className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-start gap-3 border-b border-gray-100 px-5 py-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-link" aria-hidden="true">
            <SportIcon className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium tracking-wide text-gray-500 uppercase">Solicitud de cancha</p>
            <h2 id={titleId} className="text-lg font-semibold break-words text-gray-900">
              {reservation?.court?.name ?? 'Cargando...'}
            </h2>
          </div>
          {reservation && <ReservationStatusBadge status={reservation.status} />}
          <button type="button" onClick={onClose} disabled={busy} aria-label="Cerrar" className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-50">
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        <div className={`min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm text-gray-700 ${loading && reservation ? 'opacity-60' : ''}`}>
          {!reservation && loading && (
            <p className="flex items-center gap-2 text-gray-500">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Cargando...
            </p>
          )}
          {!reservation && !loading && <p className="text-gray-600">{loaded.error || 'Esta solicitud ya no existe.'}</p>}

          {reservation && (
            <>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
                <dt className="flex items-center gap-1.5 text-gray-500">
                  <Clock className="size-4" aria-hidden="true" />
                  Cuándo
                </dt>
                <dd className="font-medium text-gray-900">
                  <span className="first-letter:uppercase">{formatDateLabel(reservation.date)}</span>, {reservation.start_time}–
                  {reservation.end_time} ({reservation.duration_hours} {reservation.duration_hours === 1 ? 'hora' : 'horas'})
                </dd>
                <dt className="flex items-center gap-1.5 text-gray-500">
                  <MapPin className="size-4" aria-hidden="true" />
                  Cancha
                </dt>
                <dd className="font-medium text-gray-900">
                  {reservation.court?.name} · {getSport(reservation.court?.sport).label}
                </dd>
                <dt className="text-gray-500">Solicitante</dt>
                <dd>
                  <RequesterLink user={reservation.user} size="sm" showRole onClick={onClose} />
                </dd>
                <dt className="text-gray-500">Solicitada</dt>
                <dd>{timeAgo(reservation.created_at)}</dd>
                {reservation.reviewed_by && (
                  <>
                    <dt className="text-gray-500">Revisada por</dt>
                    <dd>
                      {displayName(reservation.reviewed_by)}
                      {reservation.reviewed_at && <span className="text-gray-500"> · {timeAgo(reservation.reviewed_at)}</span>}
                    </dd>
                  </>
                )}
              </dl>

              {reservation.game && (
                <div className="rounded-lg bg-blue-50 p-3 text-blue-900">
                  <GameLink game={reservation.game} onNavigate={onClose} />
                  <p className="mt-1 text-sm">Este apartado pertenece al partido: para cambiarlo o liberarlo, edita o cancela el partido.</p>
                </div>
              )}
              <div>
                <p className="mb-1 text-xs font-medium tracking-wide text-gray-500 uppercase">Propósito</p>
                <p className="break-words whitespace-pre-wrap text-gray-900">{reservation.purpose}</p>
              </div>
              {reservation.rejection_reason && (
                <p className="rounded-lg bg-red-50 p-3 text-red-800">
                  <span className="font-semibold">Motivo:</span> {reservation.rejection_reason}
                </p>
              )}

              {/* Solo los responsables: las otras pendientes que chocan */}
              {isManager && isPending && reservation.conflicts && (
                <section aria-labelledby={`${titleId}-conflicts`}>
                  <h3 id={`${titleId}-conflicts`} className="mb-2 flex items-center gap-1.5 font-semibold text-gray-900">
                    {reservation.conflicts.length > 0 && <TriangleAlert className="size-4 text-amber-500" aria-hidden="true" />}
                    Otras solicitudes que chocan ({reservation.conflicts.length})
                  </h3>
                  {reservation.conflicts.length === 0 ? (
                    <p className="text-gray-500">Ninguna: si la apruebas, no se rechaza ninguna otra.</p>
                  ) : (
                    <>
                      <p className="mb-2 text-xs text-gray-500">Si apruebas esta, las siguientes se rechazarán solas ("Horario ocupado").</p>
                      <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                        {reservation.conflicts.map((conflict) => (
                          <li key={conflict.id} className="flex items-center gap-3 p-3">
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="font-medium text-gray-900">
                                {conflict.start_time}–{conflict.end_time}
                              </p>
                              <RequesterLink user={conflict.user} onClick={onClose} />
                              <p className="truncate text-xs text-gray-500">{conflict.purpose}</p>
                            </div>
                            <button type="button" onClick={() => setCurrentId(conflict.id)} className={SECONDARY_BUTTON}>
                              Ver
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </section>
              )}
              {actionError && <p className="rounded-lg bg-red-50 p-3 text-red-700">{actionError}</p>}
            </>
          )}
        </div>

        {reservation && (isManager ? isPending || reservation.can_cancel : reservation.can_cancel) && (
          <footer className="flex flex-col-reverse gap-2 border-t border-gray-100 px-5 py-4 sm:flex-row sm:justify-end">
            {reservation.can_cancel && (
              <button type="button" onClick={() => setMode('cancel')} disabled={!canAct} className={SECONDARY_BUTTON}>
                Cancelar apartado
              </button>
            )}
            {isManager && isPending && (
              <>
                <button type="button" onClick={() => setMode('reject')} disabled={!canAct} className={SECONDARY_BUTTON}>
                  <X className="size-4" aria-hidden="true" />
                  Rechazar
                </button>
                <button type="button" onClick={approve} disabled={!canAct} className={PRIMARY_BUTTON}>
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
                  Aprobar
                </button>
              </>
            )}
          </footer>
        )}
      </div>
    </Modal>
  )
}

export default ReservationDetailModal
