import { useCallback, useEffect, useRef, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import listPlugin from '@fullcalendar/list'
import interactionPlugin from '@fullcalendar/interaction'
import esLocale from '@fullcalendar/core/locales/es'
import { Loader2 } from 'lucide-react'
import { getErrorMessage } from '../../api/axios.js'
import { addDays } from '../../utils/calendarDates.js'

const DESKTOP_QUERY = '(min-width: 768px)'
const PLUGINS = [dayGridPlugin, listPlugin, interactionPlugin]

// Un elemento del backend → un evento de FullCalendar. Las fechas siguen como TEXTO: sin hora, FullCalendar
// las toma como un día completo en la zona del navegador, así que no se mueven de día.
// En un evento de todo el día, el `end` de FullCalendar es EXCLUSIVO: para que "1 al 3" pinte el 3, se manda el 4
// (solo para mostrarlo). Un evento de varios días se pinta como barra de todo el día (la hora se ve en el detalle).
function toCalendarEvent(item) {
  const allDay = !item.time || Boolean(item.end_date)
  return {
    id: `${item.kind}-${item.id}`, // los ids se repiten entre tipos
    title: item.title,
    start: allDay ? item.date : `${item.date}T${item.time}`,
    end: item.end_date ? addDays(item.end_date, 1) : undefined,
    allDay,
    backgroundColor: item.color,
    borderColor: item.color,
    textColor: '#FFFFFF',
    classNames: item.is_completed ? ['fc-task-done'] : [],
    extendedProps: { item },
  }
}

// Calendario reutilizable (calendario personal y el de un grupo), con FullCalendar en español y la semana en lunes.
// - Vista de mes en escritorio y de lista en celular (con botones para cambiar).
// - Pide solo el rango visible: fetchItems({ from, to }) → Promise<[item]> (debe ser estable: useCallback).
// - filter(item) (opcional, estable): qué elementos se muestran (ej. los filtros de "Mi calendario").
// - onItemClick(item): al tocar un elemento. onDateClick('YYYY-MM-DD') (opcional): al tocar un día.
// - refreshKey: al cambiar, vuelve a pedir lo visible (después de crear, editar o borrar algo).
// - initialDate (opcional): 'YYYY-MM-DD' donde abre.
function CalendarView({ fetchItems, filter, onItemClick, onDateClick, refreshKey = 0, initialDate }) {
  const calendarRef = useRef(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [isDesktop] = useState(() => window.matchMedia(DESKTOP_QUERY).matches)

  // FullCalendar llama a esta función cada vez que cambia el rango visible
  const loadEvents = useCallback(
    (info, success, failure) => {
      // startStr/endStr traen la hora y la zona: solo se usa la fecha. endStr es exclusivo → el día anterior.
      const from = info.startStr.slice(0, 10)
      const to = addDays(info.endStr.slice(0, 10), -1)
      setError('')
      fetchItems({ from, to }).then(
        (items) => success((filter ? items.filter(filter) : items).map(toCalendarEvent)),
        (err) => {
          setError(getErrorMessage(err))
          failure(err)
        },
      )
    },
    [fetchItems, filter],
  )

  // Después de un cambio (refreshKey) se vuelve a pedir lo visible, sin cambiar de mes
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    calendarRef.current?.getApi().refetchEvents()
  }, [refreshKey])

  return (
    <div className="relative rounded-xl border border-gray-200 bg-white p-2 shadow-sm sm:p-4">
      {error && (
        <p role="alert" className="mb-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">
          No se pudo cargar el calendario. {error}
        </p>
      )}
      {loading && (
        <span className="absolute top-3 right-3 z-10" aria-live="polite">
          <Loader2 className="size-5 animate-spin text-gray-400" aria-hidden="true" />
          <span className="sr-only">Cargando eventos...</span>
        </span>
      )}
      <FullCalendar
        ref={calendarRef}
        plugins={PLUGINS}
        locale={esLocale}
        firstDay={1}
        initialView={isDesktop ? 'dayGridMonth' : 'listMonth'}
        initialDate={initialDate}
        headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,listMonth' }}
        buttonText={{ today: 'Hoy', month: 'Mes', list: 'Lista' }}
        height="auto"
        dayMaxEvents={3}
        events={loadEvents}
        loading={setLoading}
        eventClick={(info) => {
          info.jsEvent.preventDefault()
          onItemClick(info.event.extendedProps.item)
        }}
        dateClick={onDateClick ? (info) => onDateClick(info.dateStr.slice(0, 10)) : undefined}
        noEventsContent="No hay nada en estas fechas"
        eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
      />
    </div>
  )
}

export default CalendarView
