import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarDays, ListChecks, Palette, Plus, School } from 'lucide-react'
import * as calendarApi from '../api/calendar.js'
import { getErrorMessage } from '../api/axios.js'
import { useAuth } from '../context/AuthContext.jsx'
import { CALENDAR_FILTERS_KEY, KIND_OPTIONS, UPCOMING_DAYS } from '../constants/calendar.js'
import { canManageCategories } from '../utils/permissions.js'
import { isValidDate } from '../utils/calendarDates.js'
import PageHeader from '../components/PageHeader.jsx'
import Tabs from '../components/ui/Tabs.jsx'
import CalendarView from '../components/calendar/CalendarView.jsx'
import CategoriesTab from '../components/calendar/CategoriesTab.jsx'
import EventDetailModal from '../components/calendar/EventDetailModal.jsx'
import SchoolEventsTab from '../components/calendar/SchoolEventsTab.jsx'
import TaskFormModal from '../components/calendar/TaskFormModal.jsx'
import UpcomingList from '../components/calendar/UpcomingList.jsx'

const TAB_IDS = Object.freeze({ MINE: 'mi', SCHOOL: 'escolares', CATEGORIES: 'categorias' })

// Página /calendario (acepta ?date=YYYY-MM-DD para abrir en esa fecha y ?tab=).
// - Mi calendario: eventos escolares agregados + eventos de mis grupos + mis tareas, con filtros, leyenda y
//   "Próximos 7 días".
// - Eventos escolares: todos los próximos, para agregarlos.
// - Categorías: solo Administrativo y Administrador.
function Calendar() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  // Algo cambió en otra pestaña (ej. agregaste un evento escolar): "Mi calendario" se vuelve a cargar
  const [refreshKey, setRefreshKey] = useState(0)
  const refresh = useCallback(() => setRefreshKey((key) => key + 1), [])

  const tabs = [
    { id: TAB_IDS.MINE, label: 'Mi calendario', icon: CalendarDays },
    { id: TAB_IDS.SCHOOL, label: 'Eventos escolares', icon: School },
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
      {tab === TAB_IDS.SCHOOL && <SchoolEventsTab onChanged={refresh} />}
      {tab === TAB_IDS.CATEGORIES && <CategoriesTab onChanged={refresh} />}
    </>
  )
}

// Filtros guardados en localStorage (puede fallar en modo privado: entonces se muestran todos)
function readFilters() {
  try {
    const saved = JSON.parse(localStorage.getItem(CALENDAR_FILTERS_KEY))
    if (Array.isArray(saved)) return new Set(saved)
  } catch {
    // sin localStorage o con un valor dañado
  }
  return new Set(KIND_OPTIONS.map((option) => option.value))
}

function saveFilters(kinds) {
  try {
    localStorage.setItem(CALENDAR_FILTERS_KEY, JSON.stringify([...kinds]))
  } catch {
    // si no se puede guardar, solo dura mientras la página está abierta
  }
}

function MyCalendar({ initialDate, refreshKey: externalKey, onChanged }) {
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
                  active ? 'bg-white text-gray-900 ring-gray-300' : 'bg-gray-100 text-gray-400 line-through ring-transparent'
                }`}
              >
                <span className="size-2.5 rounded-full" style={{ backgroundColor: option.color }} aria-hidden="true" />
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
        Los eventos escolares usan el color de su categoría. Toca un día para agregar una tarea.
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

        <aside className="h-fit rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <h2 className="mb-2 flex items-center gap-2 font-semibold text-gray-900">
            <ListChecks className="size-4 text-primary" aria-hidden="true" />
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
