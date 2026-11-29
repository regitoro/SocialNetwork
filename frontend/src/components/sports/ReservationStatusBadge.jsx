import { RESERVATION_STATUS_DISPLAY } from '../../constants/sports.js'

// Insignia de color con el estado de un apartado: Pendiente, Aprobado, Rechazado o Cancelado
function ReservationStatusBadge({ status }) {
  const display = RESERVATION_STATUS_DISPLAY[status]
  if (!display) return null
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] leading-4 font-semibold ${display.className}`}>
      {display.label}
    </span>
  )
}

export default ReservationStatusBadge
