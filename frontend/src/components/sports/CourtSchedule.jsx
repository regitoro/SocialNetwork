import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Trophy } from 'lucide-react'
import * as sportsApi from '../../api/sports.js'
import { getErrorMessage } from '../../api/axios.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { COURT_DAYS, COURT_SLOTS, MAX_ADVANCE_DAYS, RESERVATION_STATUS, addHours, gamePath, overlaps } from '../../constants/sports.js'
import { addDays, currentTime, formatDateLabel, formatDayParts, startOfWeek, today, weekdayOf } from '../../utils/calendarDates.js'
import { canManageSports } from '../../utils/permissions.js'
import FeedbackToast from '../ui/FeedbackToast.jsx'
import RequesterLink from './RequesterLink.jsx'
import ReservationBlockModal from './ReservationBlockModal.jsx'
import ReservationDetailModal from './ReservationDetailModal.jsx'
import ReservationFormModal from './ReservationFormModal.jsx'

const ROW_HEIGHT = 'h-14' // alto del contenido de cada hora (56 px; en el escritorio y en el celular)
// Celular: cada hora es un <li> de 56 px + py-0.5 (4 px) + la línea de abajo (1 px). Un apartado de varias horas
// mide eso por hora (menos su propio relleno y línea) para ocupar exactamente sus horas.
const MOBILE_SLOT_PX = 61

// ¿Abren las canchas ese día? (COURT_DAYS: de lunes a sábado)
const isOpenDay = (date) => COURT_DAYS.includes(weekdayOf(date))
// El primer día abierto desde date, avanzando (step 1) o retrocediendo (step -1)
const openDayFrom = (date, step) => (isOpenDay(date) ? date : openDayFrom(addDays(date, step), step))

// Cuadrícula semanal de una cancha: columnas = días abiertos (lunes a sábado, COURT_DAYS) y filas = horas de
// COURT_HOURS. Arriba, la leyenda con los mismos estilos que los bloques.
// - Apartados aprobados: bloque azul (court-booked) con el horario y el solicitante (enlace a su perfil). Los que ya
//   terminaron se ven en un azul grisáceo (court-past), para que se fundan con el gris de las horas pasadas.
// - Apartados de un partido (block.game): bloque violeta (court-game) con un trofeo y "Partido oficial: {título}"; al
//   tocarlo se abre el partido (gamePath) en lugar del detalle de la solicitud.
// - Tus solicitudes pendientes: bloque con borde punteado y "Pendiente".
// - Horas que ya pasaron (o a más de 30 días): gris, sin perder las líneas que separan las horas.
// - Hora libre: al tocarla se abre ReservationFormModal con la cancha, la fecha y la hora ya llenas.
// - Tus bloques (y todos, para los responsables) abren ReservationDetailModal.
// En el escritorio se ve la semana (flechas = semana anterior / siguiente, sin pasar de 30 días adelante); en el
// celular, un solo día (las flechas se saltan el domingo). Las fechas son texto 'YYYY-MM-DD'.
// Al cambiar de cancha o de semana NO se vacía: lo anterior se queda atenuado (y sin poder tocarse) hasta que llega
// lo nuevo, y la petición anterior se cancela.
function CourtSchedule({ court }) {
  const { user } = useAuth()
  const isManager = canManageSports(user)
  const realToday = today()
  const firstDay = openDayFrom(realToday, 1)
  const lastDay = openDayFrom(addDays(realToday, MAX_ADVANCE_DAYS), -1)
  const [focusDate, setFocusDate] = useState(firstDay) // día del celular; su semana es la del escritorio
  const weekStart = startOfWeek(focusDate)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).filter(isOpenDay)
  const [reloadKey, setReloadKey] = useState(0)
  const [loaded, setLoaded] = useState({ key: null, data: null, error: '' })
  const [picked, setPicked] = useState(null) // { date, start } de la hora libre que se tocó
  const [detailId, setDetailId] = useState(null)
  const [infoBlock, setInfoBlock] = useState(null) // bloque ajeno que se tocó (sin acceso al detalle completo)
  const [toast, setToast] = useState(null)
  const closeToast = useCallback(() => setToast(null), [setToast])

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
  const reload = () => setReloadKey((k) => k + 1)
  // Mientras carga se siguen viendo los bloques anteriores (aunque sean de otra cancha o semana), atenuados
  const blocks = loaded.data ? [...loaded.data.approved, ...loaded.data.my_pending] : []
  const blocksOf = (date) => blocks.filter((b) => b.date === date).sort((a, b) => (a.start_time < b.start_time ? -1 : 1))

  // ¿Qué hay en esa hora de ese día?
  const now = currentTime()
  // ¿Ya terminó el apartado? (las fechas y horas son texto, así que se comparan como texto)
  const isPast = (block) => block.date < realToday || (block.date === realToday && block.end_time <= now)
  const cellOf = (date, slot) => {
    const block = blocksOf(date).find((b) => overlaps(slot, addHours(slot, 1), b.start_time, b.end_time))
    if (block) return { kind: block.start_time === slot ? 'start' : 'covered', block }
    if (date < realToday || (date === realToday && slot <= now) || date > lastDay) return { kind: 'unavailable' }
    return { kind: 'free' }
  }

  // Semana (escritorio) y día (celular), siempre dentro de [firstDay, lastDay] y en un día abierto
  const clamp = (date, step) => {
    const inRange = date < firstDay ? firstDay : date > lastDay ? lastDay : date
    const open = openDayFrom(inRange, step)
    return open > lastDay ? openDayFrom(lastDay, -1) : open < firstDay ? firstDay : open
  }
  const canPrevWeek = weekStart > firstDay
  const canNextWeek = addDays(weekStart, 7) <= lastDay
  const moveWeek = (delta) => setFocusDate(clamp(addDays(weekStart, delta * 7), 1))
  const prevDay = openDayFrom(addDays(focusDate, -1), -1)
  const nextDay = openDayFrom(addDays(focusDate, 1), 1)
  const canPrevDay = prevDay >= firstDay
  const canNextDay = nextDay <= lastDay

  // El propósito NO va en el bloque (no cabe y se cortaba): se ve al tocarlo. Tus bloques (y todos, para los
  // responsables) abren el detalle completo; los ajenos, ReservationBlockModal con los datos del schedule.
  // fill = true (escritorio): el bloque se estira a toda su celda (position absolute dentro del <td>, que ya mide
  // las horas que abarca con rowSpan). En el celular se le da el alto de sus horas.
  const renderBlock = (block, { fill = false } = {}) => {
    const hours = Number(block.end_time.slice(0, 2)) - Number(block.start_time.slice(0, 2))
    const pending = block.status === RESERVATION_STATUS.PENDING
    const past = isPast(block)
    const canOpenDetail = block.is_mine || isManager // el detalle solo lo ven el solicitante y los responsables
    const size = fill ? undefined : { height: `${hours * MOBILE_SLOT_PX - 5}px` }
    const shape = `${fill ? 'absolute inset-0.5' : 'relative'} flex flex-col overflow-hidden rounded-md px-2 py-1 text-left text-xs`
    if (block.game) {
      const label = `Partido oficial: ${block.game.title}`
      return (
        <Link
          to={gamePath(block.game.id)}
          style={size}
          title={label}
          aria-label={`${label}, de ${block.start_time} a ${block.end_time}`}
          className={`${shape} focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
            past ? 'bg-court-past text-gray-500 hover:brightness-110' : 'bg-court-game text-white hover:bg-court-game-hover'
          }`}
        >
          <span className="flex items-center gap-1 font-semibold">
            <Trophy className="size-3.5 shrink-0" aria-hidden="true" />
            {block.start_time}–{block.end_time}
          </span>
          <span className="mt-auto line-clamp-2 break-words opacity-90">{label}</span>
        </Link>
      )
    }
    return (
      <div
        style={size}
        className={`${shape} ${
          pending
            ? `border-2 border-dashed border-amber-400 bg-amber-500/10 text-amber-900 ${past ? 'opacity-50' : ''}`
            : past
              ? 'bg-court-past text-gray-500 hover:brightness-110'
              : 'bg-court-booked text-white hover:bg-court-booked-hover'
        }`}
      >
        {/* El botón cubre todo el bloque; el enlace al perfil queda encima (z-10) */}
        <button
          type="button"
          onClick={() => (canOpenDetail ? setDetailId(block.id) : setInfoBlock(block))}
          className="absolute inset-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
          aria-label={`Ver el apartado de ${block.start_time} a ${block.end_time}`}
        />
        <span className="font-semibold">
          {block.start_time}–{block.end_time}
          {pending && ' · Pendiente'}
        </span>
        {!pending && (
          <span className="mt-auto min-w-0">
            <RequesterLink user={block.user} className={past ? 'text-gray-500' : 'text-white'} />
          </span>
        )}
      </div>
    )
  }

  const freeButton = (date, slot, label) => (
    <button
      type="button"
      onClick={() => setPicked({ date, start: slot })}
      className={`${ROW_HEIGHT} w-full rounded-md border border-dashed border-transparent text-xs text-gray-400 hover:border-primary hover:bg-primary/5 hover:text-link focus-visible:border-primary`}
      aria-label={`Apartar ${court.name} el ${formatDateLabel(date)} a las ${slot}`}
    >
      {label}
    </button>
  )

  // Primera carga: la cuadrícula espera invisible y entra con un fade cuando llegan los apartados (así no se ve un
  // instante sin bloques). Al cambiar de cancha o de semana: atenuada y sin poder tocarse mientras llega lo nuevo,
  // pero el atenuado empieza a los 150 ms (delay-150): si la respuesta es rápida, no parpadea.
  const gridState =
    !loaded.data && !loaded.error
      ? 'opacity-0'
      : loading
        ? 'pointer-events-none opacity-50 transition-opacity delay-150'
        : 'transition-opacity duration-200'

  return (
    <div className="space-y-3">
      {/* Leyenda: los mismos estilos que los bloques. En celular se acomoda en dos líneas */}
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-gray-600" aria-label="Leyenda">
        <li className="flex items-center gap-1.5">
          <span className="size-3.5 rounded-sm border border-dashed border-primary bg-surface" aria-hidden="true" />
          Libre, toca para apartar
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3.5 rounded-sm bg-court-booked" aria-hidden="true" />
          Apartado
        </li>
        <li className="flex items-center gap-1.5">
          <span className="flex size-3.5 items-center justify-center rounded-sm bg-court-game" aria-hidden="true">
            <Trophy className="size-2.5 text-white" />
          </span>
          Partido oficial
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3.5 rounded-sm bg-court-past" aria-hidden="true" />
          Apartado que ya pasó
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3.5 rounded-sm border-2 border-dashed border-amber-400 bg-amber-500/10" aria-hidden="true" />
          Tu solicitud pendiente
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3.5 rounded-sm bg-white/[0.04] ring-1 ring-white/10" aria-hidden="true" />
          No disponible
        </li>
      </ul>

      {loaded.error && !loading && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-surface p-3 text-sm text-red-700">
          <span>No se pudo cargar el horario. {loaded.error}</span>
          <button type="button" onClick={reload} className="flex shrink-0 items-center gap-1.5 font-semibold hover:underline">
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {/* Escritorio: la semana (lunes a sábado) */}
      <div className="hidden md:block">
        <div className="mb-2 flex items-center justify-between">
          <NavButton direction="prev" disabled={!canPrevWeek} onClick={() => moveWeek(-1)} label="Semana anterior" />
          <p className="flex items-center gap-2 text-sm font-medium text-gray-700" aria-live="polite">
            {formatDateLabel(days[0], { weekday: false, year: false })} – {formatDateLabel(days.at(-1), { weekday: false })}
            <Loader2 className={`size-4 animate-spin text-gray-400 ${loading ? '' : 'invisible'}`} aria-hidden="true" />
          </p>
          <NavButton direction="next" disabled={!canNextWeek} onClick={() => moveWeek(1)} label="Semana siguiente" />
        </div>
        <div className={`overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface ${gridState}`} aria-busy={loading}>
          <table className="w-full table-fixed border-collapse text-sm">
            <caption className="sr-only">Horario de {court.name}</caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="w-16 p-2 text-xs font-medium text-gray-500">
                  Hora
                </th>
                {days.map((date) => {
                  const parts = formatDayParts(date)
                  return (
                    <th key={date} scope="col" className={`p-2 text-center ${date === realToday ? 'text-link' : 'text-gray-700'}`}>
                      <span className="block text-xs font-medium first-letter:uppercase">{parts.weekday}</span>
                      <span className="text-base font-semibold tabular-nums">{parts.day}</span>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {COURT_SLOTS.map((slot) => (
                // h-15 (60 px = 56 del contenido + 4 del relleno de las celdas): alto fijo aunque todas sus celdas sean bloques
                <tr key={slot} className="h-15 border-b border-line last:border-0">
                  <th scope="row" className="p-1 text-right align-top text-xs font-normal text-gray-500">
                    {slot}
                  </th>
                  {days.map((date) => {
                    const cell = cellOf(date, slot)
                    if (cell.kind === 'covered') return null // lo ocupa el bloque que empezó antes (rowSpan)
                    if (cell.kind === 'start') {
                      const hours = Number(cell.block.end_time.slice(0, 2)) - Number(slot.slice(0, 2))
                      return (
                        <td key={date} rowSpan={hours} className="relative p-0.5 align-top">
                          {renderBlock(cell.block, { fill: true })}
                        </td>
                      )
                    }
                    return (
                      <td key={date} className={`p-0.5 align-top ${cell.kind === 'unavailable' ? 'bg-white/[0.025]' : ''}`}>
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

      {/* Celular: un día a la vez (las flechas se saltan el domingo) */}
      <div className="md:hidden">
        <div className="mb-2 flex items-center justify-between">
          <NavButton direction="prev" disabled={!canPrevDay} onClick={() => setFocusDate(clamp(prevDay, -1))} label="Día anterior" />
          <p className="flex items-center gap-2 text-sm font-medium text-gray-700 first-letter:uppercase" aria-live="polite">
            {formatDateLabel(focusDate, { year: false })}
            <Loader2 className={`size-4 animate-spin text-gray-400 ${loading ? '' : 'invisible'}`} aria-hidden="true" />
          </p>
          <NavButton direction="next" disabled={!canNextDay} onClick={() => setFocusDate(clamp(nextDay, 1))} label="Día siguiente" />
        </div>
        <ul className={`rounded-[var(--radius-card)] border border-line bg-surface p-1 ${gridState}`} aria-busy={loading}>
          {COURT_SLOTS.map((slot) => {
            const cell = cellOf(focusDate, slot)
            if (cell.kind === 'covered') return null
            return (
              <li key={slot} className="flex gap-2 border-b border-line py-0.5 last:border-0">
                <span className="w-12 shrink-0 pt-1 text-right text-xs text-gray-500">{slot}</span>
                <div className={`min-w-0 flex-1 rounded-md ${cell.kind === 'unavailable' ? 'bg-white/[0.025]' : ''}`}>
                  {cell.kind === 'start' && renderBlock(cell.block)}
                  {cell.kind === 'free' && freeButton(focusDate, slot, 'Libre · Tocar para apartar')}
                  {cell.kind === 'unavailable' && <div className={ROW_HEIGHT} />}
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      <ReservationFormModal
        open={Boolean(picked)}
        court={court}
        date={picked?.date}
        start={picked?.start}
        busy={picked ? blocksOf(picked.date) : []}
        autoApprove={isManager}
        onClose={() => setPicked(null)}
        onCreated={(reservation) => {
          reload()
          // Los responsables no mandan solicitud: el backend lo deja aprobado de una vez
          const text =
            reservation?.status === RESERVATION_STATUS.APPROVED
              ? 'Cancha apartada. Las solicitudes pendientes que chocaban se rechazaron solas.'
              : 'Solicitud enviada. Te avisaremos cuando la revisen.'
          setToast({ id: Date.now(), text })
        }}
      />
      <ReservationBlockModal block={infoBlock} courtName={court.name} onClose={() => setInfoBlock(null)} />
      <ReservationDetailModal reservationId={detailId} onClose={() => setDetailId(null)} onChanged={reload} />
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
      className="rounded-full p-2 text-gray-600 hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-30"
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  )
}

export default CourtSchedule
