import { ChevronRight, Clock } from 'lucide-react'
import { getSport } from '../../constants/sports.js'
import { formatDateLabel } from '../../utils/calendarDates.js'
import GameLink from './GameLink.jsx'
import RequesterLink from './RequesterLink.jsx'
import ReservationStatusBadge from './ReservationStatusBadge.jsx'

// Fila de un apartado: cancha, fecha y hora, propósito, estado (con el motivo si se rechazó o canceló) y, opcional,
// el solicitante con su avatar y enlace a su perfil (showUser, en "Solicitudes") y los botones (actions).
// onOpen (opcional): al tocar la fila se abre el detalle (ReservationDetailModal). Un botón invisible cubre la fila
// y los botones y el enlace al perfil quedan encima (z-10), para no meter un botón dentro de otro.
// Apartado de un partido (reservation.game): en lugar del propósito, "Partido oficial: {título}" con enlace al partido,
// y sin botones (no se cancela desde aquí: se edita o cancela el partido).
function ReservationItem({ reservation, showUser = false, actions, onOpen }) {
  const SportIcon = getSport(reservation.court?.sport).icon
  return (
    <li
      className={`relative flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4  sm:flex-row sm:items-start ${
        onOpen ? 'hover:border-line-strong hover:bg-white/[0.04]' : ''
      }`}
    >
      {onOpen && (
        <button
          type="button"
          onClick={() => onOpen(reservation)}
          className="absolute inset-0 rounded-[var(--radius-card)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          aria-label={`Ver el detalle de la solicitud de ${reservation.court?.name ?? 'la cancha'}, ${reservation.start_time} a ${reservation.end_time}`}
        />
      )}
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-link" aria-hidden="true">
        <SportIcon className="size-5" />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-gray-900">{reservation.court?.name ?? 'Cancha eliminada'}</p>
          <ReservationStatusBadge status={reservation.status} />
        </div>
        <p className="flex items-center gap-1.5 text-sm text-gray-700">
          <Clock className="size-4 shrink-0 text-gray-400" aria-hidden="true" />
          <span className="first-letter:uppercase">{formatDateLabel(reservation.date)}</span> · {reservation.start_time}–
          {reservation.end_time}
        </p>
        {showUser && reservation.user && (
          <div className="text-sm">
            <RequesterLink user={reservation.user} size="xs" />
          </div>
        )}
        {reservation.game ? (
          <GameLink game={reservation.game} className="text-sm" />
        ) : (
          <p className="text-sm break-words text-gray-600">{reservation.purpose}</p>
        )}
        {reservation.rejection_reason && (
          <p className="text-sm text-red-700">
            <span className="font-medium">Motivo:</span> {reservation.rejection_reason}
          </p>
        )}
      </div>
      <div className="relative z-10 flex shrink-0 flex-wrap items-center gap-2">
        {!reservation.game && actions}
        {onOpen && <ChevronRight className="hidden size-5 text-gray-400 sm:block" aria-hidden="true" />}
      </div>
    </li>
  )
}

export default ReservationItem
