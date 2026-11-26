import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, RefreshCw } from 'lucide-react'
import * as sportsApi from '../../api/sports.js'
import { getErrorMessage } from '../../api/axios.js'
import { COURT_SLOTS, MAX_ADVANCE_DAYS, addHours, overlaps } from '../../constants/sports.js'
import { addDays, currentTime, formatDateLabel, formatDayParts, startOfWeek, today } from '../../utils/calendarDates.js'
import FeedbackToast from '../ui/FeedbackToast.jsx'
import ReservationFormModal from './ReservationFormModal.jsx'

const ROW_HEIGHT = 'h-14' // alto de cada bloque de 1 hora (en el escritorio y en el celular)
const ROW_PX = 56 // el mismo alto en px, para los apartados de varias horas

// Cuadrícula semanal de una cancha: columnas = días (lunes a domingo) y filas = horas de COURT_HOURS.
// - Apartados aprobados: bloque de color con el propósito y "Apartado por @usuario".
// - Tus solicitudes pendientes: bloque con borde punteado y "Pendiente".
// - Horas que ya pasaron (o a más de 30 días): gris.
// - Hora libre: al tocarla se abre ReservationFormModal con la cancha, la fecha y la hora ya llenas.
// En el escritorio se ve la semana completa (flechas = semana anterior / siguiente, sin pasar de 30 días adelante);
// en el celular, un solo día (flechas = día anterior / siguiente). Las fechas son texto 'YYYY-MM-DD'.
function CourtSchedule({ court }) {
  const firstDay = today()
  const lastDay = addDays(firstDay, MAX_ADVANCE_DAYS)
  const [focusDate, setFocusDate] = useState(firstDay) // día del celular; su semana es la del escritorio
  const weekStart = startOfWeek(focusDate)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const [reloadKey, setReloadKey] = useState(0)
  const [loaded, setLoaded] = useState({ key: null, data: null, error: '' })
  const [picked, setPicked] = useState(null) // { date, start } de la hora libre que se tocó
  const [toast, setToast] = useState(null)
  const closeToast = useCallback(() => setToast(null), [setToast])

  // Se pide la semana visible (7 días; el máximo del backend es 14). Si cambias de semana antes de que responda,
  // la petición anterior se cancela.
  const requestKey = `${court.id}|${weekStart}|${reloadKey}`
  useEffect(() => {
    const controller = new AbortController()
    sportsApi.getCourtSchedule(court.id, { from: weekStart, to: addDays(weekStart, 6) }, { signal: controller.signal }).then(
      (data) => setLoaded({ key: requestKey, data, error: '' }),
      (err) => {
        if (!controller.signal.aborted) setLoaded((prev) => ({ ...prev, key: requestKey, error: getErrorMessage(err) }))
      },
    )
    return () => controller.abort()
  }, [court.id, weekStart, requestKey])

  const loading = loaded.key !== requestKey
  const data = loaded.data?.court.id === court.id ? loaded.data : null
  const blocks = data ? [...data.approved, ...data.my_pending] : []
  const blocksOf = (date) => blocks.filter((b) => b.date === date).sort((a, b) => (a.start_time < b.start_time ? -1 : 1))

  // ¿Qué hay en esa hora de ese día?
  const now = currentTime()
  const cellOf = (date, slot) => {
    const block = blocksOf(date).find((b) => overlaps(slot, addHours(slot, 1), b.start_time, b.end_time))
    if (block) return { kind: block.start_time === slot ? 'start' : 'covered', block }
    if (date < firstDay || (date === firstDay && slot <= now) || date > lastDay) return { kind: 'unavailable' }
    return { kind: 'free' }
  }

  // Cambiar de semana (escritorio) o de día (celular) sin salir de hoy … hoy + 30 días
  const clamp = (date) => (date < firstDay ? firstDay : date > lastDay ? lastDay : date)
  const canPrevWeek = weekStart > firstDay
  const canNextWeek = addDays(weekStart, 7) <= lastDay
  const moveWeek = (delta) => setFocusDate(clamp(addDays(weekStart, delta * 7)))
  const canPrevDay = focusDate > firstDay
  const canNextDay = focusDate < lastDay

  const renderBlock = (block, { compact = false } = {}) => {
    const hours = Number(block.end_time.slice(0, 2)) - Number(block.start_time.slice(0, 2))
    const pending = block.status === 'pending'
    return (
      <div
        style={{ height: `${hours * ROW_PX - 4}px` }}
        className={`flex flex-col overflow-hidden rounded-md px-2 py-1 text-left text-xs ${
          pending ? 'border-2 border-dashed border-amber-400 bg-amber-50 text-amber-900' : 'bg-primary text-white'
        }`}
        title={`${block.start_time}–${block.end_time} · ${block.purpose}`}
      >
        <span className="font-semibold">
          {block.start_time}–{block.end_time}
          {pending && ' · Pendiente'}
        </span>
        <span className={compact ? 'line-clamp-1' : 'line-clamp-2'}>{block.purpose}</span>
        {!pending && (
          <span className="mt-auto truncate opacity-90">
            {block.game ? 'Partido programado' : `Apartado por @${block.user.username}`}
          </span>
        )}
      </div>
    )
  }

  const freeButton = (date, slot, label) => (
    <button
      type="button"
      onClick={() => setPicked({ date, start: slot })}
      className={`${ROW_HEIGHT} w-full rounded-md border border-dashed border-transparent text-xs text-gray-400 hover:border-primary hover:bg-primary/5 hover:text-primary focus-visible:border-primary`}
      aria-label={`Apartar ${court.name} el ${formatDateLabel(date)} a las ${slot}`}
    >
      {label}
    </button>
  )

  const busyOfPicked = picked ? blocksOf(picked.date) : []

  return (
    <div className="space-y-3">
      {loaded.error && !loading && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span>No se pudo cargar el horario. {loaded.error}</span>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="flex shrink-0 items-center gap-1.5 font-semibold hover:underline">
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {/* Escritorio: semana completa */}
      <div className="hidden md:block">
        <div className="mb-2 flex items-center justify-between">
          <NavButton direction="prev" disabled={!canPrevWeek} onClick={() => moveWeek(-1)} label="Semana anterior" />
          <p className="flex items-center gap-2 text-sm font-medium text-gray-700" aria-live="polite">
            {formatDateLabel(days[0], { weekday: false, year: false })} – {formatDateLabel(days[6], { weekday: false })}
            {loading && <Loader2 className="size-4 animate-spin text-gray-400" aria-label="Cargando" />}
          </p>
          <NavButton direction="next" disabled={!canNextWeek} onClick={() => moveWeek(1)} label="Semana siguiente" />
        </div>
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full table-fixed border-collapse text-sm">
            <caption className="sr-only">Horario de {court.name}</caption>
            <thead>
              <tr className="border-b border-gray-200">
                <th scope="col" className="w-16 p-2 text-xs font-medium text-gray-500">
                  Hora
                </th>
                {days.map((date) => {
                  const parts = formatDayParts(date)
                  return (
                    <th key={date} scope="col" className={`p-2 text-center ${date === firstDay ? 'text-primary' : 'text-gray-700'}`}>
                      <span className="block text-xs font-medium uppercase">{parts.weekday}</span>
                      <span className="text-base font-semibold">{parts.day}</span>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {COURT_SLOTS.map((slot) => (
                <tr key={slot} className="border-b border-gray-100 last:border-0">
                  <th scope="row" className="p-1 text-right align-top text-xs font-normal text-gray-500">
                    {slot}
                  </th>
                  {days.map((date) => {
                    const cell = cellOf(date, slot)
                    if (cell.kind === 'covered') return null // lo ocupa el bloque que empezó antes (rowSpan)
                    if (cell.kind === 'start') {
                      const hours = Number(cell.block.end_time.slice(0, 2)) - Number(slot.slice(0, 2))
                      return (
                        <td key={date} rowSpan={hours} className="p-0.5 align-top">
                          {renderBlock(cell.block, { compact: hours === 1 })}
                        </td>
                      )
                    }
                    return (
                      <td key={date} className={`p-0.5 align-top ${cell.kind === 'unavailable' ? 'bg-gray-100' : ''}`}>
                        {cell.kind === 'free' ? freeButton(date, slot, '') : <div className={ROW_HEIGHT} />}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Celular: un día a la vez */}
      <div className="md:hidden">
        <div className="mb-2 flex items-center justify-between">
          <NavButton direction="prev" disabled={!canPrevDay} onClick={() => setFocusDate(clamp(addDays(focusDate, -1)))} label="Día anterior" />
          <p className="flex items-center gap-2 text-sm font-medium text-gray-700 first-letter:uppercase" aria-live="polite">
            {formatDateLabel(focusDate, { year: false })}
            {loading && <Loader2 className="size-4 animate-spin text-gray-400" aria-label="Cargando" />}
          </p>
          <NavButton direction="next" disabled={!canNextDay} onClick={() => setFocusDate(clamp(addDays(focusDate, 1)))} label="Día siguiente" />
        </div>
        <ul className="rounded-xl border border-gray-200 bg-white p-1">
          {COURT_SLOTS.map((slot) => {
            const cell = cellOf(focusDate, slot)
            if (cell.kind === 'covered') return null
            return (
              <li key={slot} className="flex gap-2 border-b border-gray-100 py-0.5 last:border-0">
                <span className="w-12 shrink-0 pt-1 text-right text-xs text-gray-500">{slot}</span>
                <div className={`min-w-0 flex-1 rounded-md ${cell.kind === 'unavailable' ? 'bg-gray-100' : ''}`}>
                  {cell.kind === 'start' && renderBlock(cell.block)}
                  {cell.kind === 'free' && freeButton(focusDate, slot, 'Libre · Tocar para apartar')}
                  {cell.kind === 'unavailable' && <div className={ROW_HEIGHT} />}
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      {/* Leyenda */}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm border border-dashed border-gray-300 bg-white" aria-hidden="true" />
          Libre (toca para apartar)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-primary" aria-hidden="true" />
          Apartado
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm border-2 border-dashed border-amber-400 bg-amber-50" aria-hidden="true" />
          Tu solicitud pendiente
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-gray-200" aria-hidden="true" />
          No disponible
        </li>
      </ul>

      <ReservationFormModal
        open={Boolean(picked)}
        court={court}
        date={picked?.date}
        start={picked?.start}
        busy={busyOfPicked}
        onClose={() => setPicked(null)}
        onCreated={() => {
          setReloadKey((k) => k + 1)
          setToast({ id: Date.now(), text: 'Solicitud enviada. Te avisaremos cuando la revisen.' })
        }}
      />
      {toast && <FeedbackToast key={toast.id} text={toast.text} onClose={closeToast} />}
    </div>
  )
}

function NavButton({ direction, disabled, onClick, label }) {
  const Icon = direction === 'prev' ? ChevronLeft : ChevronRight
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="rounded-full p-2 text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30"
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  )
}

export default CourtSchedule
