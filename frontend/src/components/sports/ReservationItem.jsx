import { Clock, User } from 'lucide-react'
import { getSport } from '../../constants/sports.js'
import { formatDateLabel } from '../../utils/calendarDates.js'
import ReservationStatusBadge from './ReservationStatusBadge.jsx'

// Fila de un apartado: cancha, fecha y hora, propósito, estado (con el motivo si se rechazó o canceló) y, opcional,
// el solicitante (showUser, en "Solicitudes") y los botones (actions).
function ReservationItem({ reservation, showUser = false, actions }) {
  const SportIcon = getSport(reservation.court?.sport).icon
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:flex-row sm:items-start">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden="true">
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
          <p className="flex items-center gap-1.5 text-sm text-gray-700">
            <User className="size-4 shrink-0 text-gray-400" aria-hidden="true" />@{reservation.user.username}
          </p>
        )}
        <p className="text-sm break-words text-gray-600">{reservation.purpose}</p>
        {reservation.rejection_reason && (
          <p className="text-sm text-red-700">
            <span className="font-medium">Motivo:</span> {reservation.rejection_reason}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </li>
  )
}

export default ReservationItem
