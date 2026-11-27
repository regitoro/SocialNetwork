import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarDays, ListChecks, Palette, Plus, School, Square } from 'lucide-react'
import * as calendarApi from '../api/calendar.js'
import { getErrorMessage } from '../api/axios.js'
import { useAuth } from '../context/AuthContext.jsx'
import { CALENDAR_FILTERS_KEY, EVENT_KINDS, KIND_OPTIONS, UPCOMING_DAYS } from '../constants/calendar.js'
import { useCalendarColors } from '../hooks/useCalendarColors.js'
import { canManageCategories } from '../utils/permissions.js'
import { isValidDate } from '../utils/calendarDates.js'
import PageHeader from '../components/PageHeader.jsx'
import Tabs from '../components/ui/Tabs.jsx'
import CalendarView from '../components/calendar/CalendarView.jsx'
import CategoriesTab from '../components/calendar/CategoriesTab.jsx'
import EventDetailModal from '../components/calendar/EventDetailModal.jsx'
import InstitutionalCalendar from '../components/calendar/InstitutionalCalendar.jsx'
import TaskFormModal from '../components/calendar/TaskFormModal.jsx'
import UpcomingList from '../components/calendar/UpcomingList.jsx'

const TAB_IDS = Object.freeze({ MINE: 'mi', INSTITUTIONAL: 'institucional', CATEGORIES: 'categorias' })

// Página /calendario (acepta ?date=YYYY-MM-DD para abrir en esa fecha y ?tab=).
// - Mi calendario: eventos escolares agregados + eventos de mis grupos + mis tareas, con filtros, leyenda y
//   "Próximos 7 días".
// - Calendario institucional: todos los eventos escolares en el calendario, para agregarlos (y crearlos, editarlos
//   o borrarlos: Administrativo y Administrador).
// - Categorías: solo Administrativo y Administrador.
function Calendar() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  // Algo cambió en otra pestaña (ej. agregaste un evento escolar): "Mi calendario" se vuelve a cargar
  const [refreshKey, setRefreshKey] = useState(0)
  const refresh = useCallback(() => setRefreshKey((key) => key + 1), [])

  const tabs = [
    { id: TAB_IDS.MINE, label: 'Mi calendario', icon: CalendarDays },
    { id: TAB_IDS.INSTITUTIONAL, label: 'Calendario institucional', icon: School },
    ...(canManageCategories(user) ? [{ id: TAB_IDS.CATEGORIES, label: 'Categorías', icon: Palette }] : []),
  ]
  const requested = searchParams.get('tab')
  const tab = tabs.some((t) => t.id === requested) ? requested : TAB_IDS.MINE
  const dateParam = searchParams.get('date')
  const initialDate = isValidDate(dateParam) ? dateParam : undefined

  return (
    <>
      <PageHeader title="Calendario" description="Eventos escolares, eventos de tus grupos y tus tareas." />
      <Tabs
        label="Secciones del calendario"
        tabs={tabs}
        active={tab}
        onChange={(id) => setSearchParams(id === TAB_IDS.MINE ? {} : { tab: id }, { replace: true })}
      />

      {/* key: al llegar con otra ?date= (ej. desde una notificación) el calendario se abre en esa fecha */}
      {tab === TAB_IDS.MINE && <MyCalendar key={initialDate} initialDate={initialDate} refreshKey={refreshKey} onChanged={refresh} />}
      {tab === TAB_IDS.INSTITUTIONAL && <InstitutionalCalendar key={initialDate} initialDate={initialDate} onChanged={refresh} />}
      {tab === TAB_IDS.CATEGORIES && <CategoriesTab onChanged={refresh} />}
    </>
  )
}

// Filtros guardados en localStorage: los tipos OCULTOS (puede fallar en modo privado: entonces se muestran todos).
// Devuelve los tipos que se MUESTRAN.
function readFilters() {
  const all = KIND_OPTIONS.map((option) => option.value)
  try {
    const hidden = JSON.parse(localStorage.getItem(CALENDAR_FILTERS_KEY))
    if (Array.isArray(hidden)) return new Set(all.filter((kind) => !hidden.includes(kind)))
  } catch {
    // sin localStorage o con un valor dañado
  }
  return new Set(all)
}

function saveFilters(kinds) {
  try {
    const hidden = KIND_OPTIONS.map((option) => option.value).filter((kind) => !kinds.has(kind))
    localStorage.setItem(CALENDAR_FILTERS_KEY, JSON.stringify(hidden))
  } catch {
    // si no se puede guardar, solo dura mientras la página está abierta
  }
}

// Muestra de la leyenda, con el mismo estilo que en el calendario: los eventos con bloque de color sólido y las
// tareas con borde, fondo claro y casilla. color null = las paletas todavía se están cargando.
function LegendSwatch({ kind, color }) {
  const shown = color ?? '#9CA3AF'
  if (kind === EVENT_KINDS.TASK) {
    return (
      <span
        className="flex size-4 items-center justify-center rounded-sm border-[1.5px]"
        style={{ borderColor: shown, backgroundColor: `${shown}33` }}
        aria-hidden="true"
      >
        <Square className="size-2.5" style={{ color: shown }} strokeWidth={3} />
      </span>
    )
  }
  return <span className="size-4 rounded-sm" style={{ backgroundColor: shown }} aria-hidden="true" />
}

function MyCalendar({ initialDate, refreshKey: externalKey, onChanged }) {
  const { colors } = useCalendarColors()
  const legendColor = {
    [EVENT_KINDS.SCHOOL]: colors?.default_category_color,
    [EVENT_KINDS.GROUP]: colors?.group_event_color,
    [EVENT_KINDS.TASK]: colors?.default_task_color,
    [EVENT_KINDS.RESERVATION]: colors?.reservation_color,
  }
  const [kinds, setKinds] = useState(readFilters)
  const [localKey, setLocalKey] = useState(0)
  const [selected, setSelected] = useState(null)
  const [newTaskDate, setNewTaskDate] = useState(null) // fecha de la tarea nueva (abre el modal)
  const [upcoming, setUpcoming] = useState({ items: [], loading: true, error: '' })
  const refreshKey = externalKey + localKey

  const changed = useCallback(() => {
    setLocalKey((key) => key + 1)
    onChanged()
  }, [onChanged])

  const toggleKind = (kind) => {
    const next = new Set(kinds)
    if (next.has(kind)) next.delete(kind)
    else next.add(kind)
    setKinds(next)
    saveFilters(next)
  }

  const fetchItems = useCallback((range) => calendarApi.getCalendar(range), [])
  const filter = useCallback((item) => kinds.has(item.kind), [kinds])

  // "Próximos 7 días": se vuelve a pedir después de cada cambio
  useEffect(() => {
    let cancelled = false
    calendarApi.getUpcoming(UPCOMING_DAYS).then(
      (items) => !cancelled && setUpcoming({ items, loading: false, error: '' }),
      (err) => !cancelled && setUpcoming({ items: [], loading: false, error: getErrorMessage(err) }),
    )
    return () => {
      cancelled = true
    }
  }, [refreshKey])

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Mostrar en el calendario" className="flex flex-wrap gap-1.5">
          {KIND_OPTIONS.map((option) => {
            const active = kinds.has(option.value)
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => toggleKind(option.value)}
                aria-pressed={active}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ring-1 ${
                  active ? 'bg-surface text-gray-900 ring-gray-300' : 'bg-gray-100 text-gray-400 line-through ring-transparent'
                }`}
              >
                <LegendSwatch kind={option.value} color={legendColor[option.value]} />
                {option.label}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={() => setNewTaskDate(initialDate ?? '')}
          className="ml-auto flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
        >
          <Plus className="size-4" aria-hidden="true" />
          Nueva tarea
        </button>
      </div>
      <p className="mb-3 text-xs text-gray-500">
        Los <strong className="font-semibold">eventos</strong> se ven como bloques de color sólido (los escolares con el
        color de su categoría; los de tus grupos, siempre del mismo color
        {colors && ` (${colors.names[colors.group_event_color]?.toLowerCase()})`}). Las{' '}
        <strong className="font-semibold">tareas</strong> llevan borde de color, fondo claro y una casilla: ☐ pendiente,
        ☑ completada. Tus <strong className="font-semibold">apartados de canchas</strong> aprobados también aparecen
        {colors && ` (${colors.names[colors.reservation_color]?.toLowerCase()})`}. Toca un día para agregar una tarea.
      </p>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <CalendarView
          fetchItems={fetchItems}
          filter={filter}
          refreshKey={refreshKey}
          initialDate={initialDate}
          onItemClick={setSelected}
          onDateClick={setNewTaskDate}
        />

        <aside className="h-fit rounded-xl border border-gray-200 bg-surface p-4 shadow-sm">
          <h2 className="mb-2 flex items-center gap-2 font-semibold text-gray-900">
            <ListChecks className="size-4 text-link" aria-hidden="true" />
            Próximos {UPCOMING_DAYS} días
          </h2>
          <UpcomingList
            items={upcoming.items.filter((item) => kinds.has(item.kind))}
            loading={upcoming.loading}
            error={upcoming.error}
            onItemClick={setSelected}
          />
        </aside>
      </div>

      <EventDetailModal item={selected} onClose={() => setSelected(null)} onChanged={changed} />
      <TaskFormModal
        open={newTaskDate !== null}
        initialDate={newTaskDate || undefined}
        onClose={() => setNewTaskDate(null)}
        onSaved={changed}
      />
    </>
  )
}

export default Calendar
