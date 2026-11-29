import { useId, useRef, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import * as sportsApi from '../../api/sports.js'
import { getErrorMessage } from '../../api/axios.js'
import {
  COURT_HOURS,
  MAX_PURPOSE,
  MAX_RESERVATION_HOURS,
  MIN_PURPOSE,
  MIN_RESERVATION_HOURS,
  addHours,
  overlaps,
} from '../../constants/sports.js'
import { formatDateLabel } from '../../utils/calendarDates.js'
import Modal from '../ui/Modal.jsx'
import { INPUT_CLASS, LABEL_CLASS, PRIMARY_BUTTON, SECONDARY_BUTTON } from './styles.js'

// Solicitar un apartado: la cancha, la fecha y la hora de inicio llegan ya elegidas (la hora libre que se tocó en
// CourtSchedule). Se elige la duración (1 a 3 horas, sin pasar del cierre ni chocar con lo ocupado) y el propósito.
// busy: bloques [{ start_time, end_time }] de ese día que ya están ocupados (aprobados y tus pendientes).
// autoApprove: true para los responsables (Administrador y Administrativo): no mandan solicitud, el backend lo deja
// aprobado de una vez (solo cambian los textos; la regla vive en el backend).
// <ReservationFormModal open court={court} date="2026-12-01" start="09:00" busy={[...]} onClose={..} onCreated={..} />
function ReservationFormModal({ open, ...props }) {
  return open ? <ReservationForm {...props} /> : null
}

// Duraciones posibles desde start: se detiene en la primera hora que choca o que pasa del cierre
function availableDurations(start, busy) {
  const options = []
  for (let hours = MIN_RESERVATION_HOURS; hours <= MAX_RESERVATION_HOURS; hours++) {
    const end = addHours(start, hours)
    if (end > COURT_HOURS.close || busy.some((b) => overlaps(start, end, b.start_time, b.end_time))) break
    options.push(hours)
  }
  return options
}

function ReservationForm({ court, date, start, busy = [], autoApprove = false, onClose, onCreated }) {
  const durations = availableDurations(start, busy)
  const [hours, setHours] = useState(durations[0] ?? MIN_RESERVATION_HOURS)
  const [purpose, setPurpose] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()
  const durationId = useId()
  const purposeId = useId()
  const purposeRef = useRef(null)

  const trimmed = purpose.trim()
  const canSubmit = durations.length > 0 && trimmed.length >= MIN_PURPOSE && !saving

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canSubmit) return
    setSaving(true)
    setError('')
    try {
      const reservation = await sportsApi.createReservation({
        court_id: court.id,
        date,
        start_time: start,
        end_time: addHours(start, hours),
        purpose: trimmed,
      })
      onCreated(reservation)
      onClose()
    } catch (err) {
      // Ej. 409 "Ese horario ya está apartado" o 400 por el límite de solicitudes pendientes
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} closeDisabled={saving} size="sm" labelledBy={titleId} initialFocusRef={purposeRef}>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            Apartar cancha
          </h2>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Cerrar" className="rounded-full p-1.5 text-gray-500 hover:bg-white/[0.06] disabled:opacity-50">
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        <fieldset disabled={saving} className="space-y-4 px-5 py-5">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-lg bg-gray-50 p-3 text-sm">
            <dt className="text-gray-500">Cancha</dt>
            <dd className="font-medium text-gray-900">{court.name}</dd>
            <dt className="text-gray-500">Fecha</dt>
            <dd className="font-medium text-gray-900 first-letter:uppercase">{formatDateLabel(date)}</dd>
            <dt className="text-gray-500">Inicio</dt>
            <dd className="font-medium text-gray-900">{start}</dd>
          </dl>
          <div>
            <label htmlFor={durationId} className={LABEL_CLASS}>
              Duración
            </label>
            <select id={durationId} value={hours} onChange={(e) => setHours(Number(e.target.value))} className={INPUT_CLASS}>
              {durations.map((option) => (
                <option key={option} value={option}>
                  {option} {option === 1 ? 'hora' : 'horas'} (hasta las {addHours(start, option)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={purposeId} className={LABEL_CLASS}>
              Propósito
            </label>
            <textarea
              id={purposeId}
              ref={purposeRef}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              maxLength={MAX_PURPOSE}
              rows={3}
              placeholder="Ej. Partido amistoso de Ingeniería"
              className={INPUT_CLASS}
            />
            <p className="mt-1 text-xs text-gray-500">
              Mínimo {MIN_PURPOSE} caracteres.{' '}
              {autoApprove
                ? 'Como responsable, queda apartada de una vez (las solicitudes pendientes que choquen se rechazan solas).'
                : 'Un responsable revisará tu solicitud.'}
            </p>
          </div>
        </fieldset>

        {error && <p className="mx-5 mb-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-700">{error}</p>}

        <footer className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={saving} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="submit" disabled={!canSubmit} className={PRIMARY_BUTTON}>
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {saving ? 'Guardando...' : autoApprove ? 'Apartar' : 'Enviar solicitud'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}

export default ReservationFormModal
