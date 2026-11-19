import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Check, Loader2, MapPin, Plus, RefreshCw } from 'lucide-react'
import * as calendarApi from '../../api/calendar.js'
import { getErrorMessage } from '../../api/axios.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { canCreateSchoolEvent } from '../../utils/permissions.js'
import { formatDateLabel } from '../../utils/calendarDates.js'
import EventDetailModal from './EventDetailModal.jsx'
import EventFormModal from './EventFormModal.jsx'

// Pestaña "Eventos escolares" de /calendario: los próximos eventos escolares (de hoy a 93 días), agrupados por fecha
// y filtrables por categoría, con "Agregar" / "Agregado ✓". Administrativo y Administrador ven "Nuevo evento
// escolar". onChanged(): algo cambió (para que "Mi calendario" se actualice).
function SchoolEventsTab({ onChanged }) {
  const { user } = useAuth()
  const [events, setEvents] = useState([])
  const [categories, setCategories] = useState([])
  const [categoryId, setCategoryId] = useState('')
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [selected, setSelected] = useState(null)
  const [creating, setCreating] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    calendarApi.getCategories().then(setCategories, () => {})
  }, [])

  useEffect(() => {
    let cancelled = false
    calendarApi.getEvents({ categoryId }).then(
      (list) => {
        if (cancelled) return
        setEvents(list)
        setStatus('ready')
      },
      (err) => {
        if (cancelled) return
        setError(getErrorMessage(err))
        setStatus('error')
      },
    )
    return () => {
      cancelled = true
    }
  }, [categoryId, reloadKey])

  const reload = useCallback(() => {
    setReloadKey((key) => key + 1)
    onChanged?.()
  }, [onChanged])

  // Agregar o quitar de mi calendario: se actualiza solo esa fila
  const toggleAdded = async (event) => {
    setBusyId(event.id)
    try {
      if (event.added) await calendarApi.removeFromCalendar(event.id)
      else await calendarApi.addToCalendar(event.id)
      setEvents((prev) => prev.map((e) => (e.id === event.id ? { ...e, added: !event.added } : e)))
      onChanged?.()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  // Agrupados por fecha de inicio
  const byDay = new Map()
  events.forEach((event) => byDay.set(event.date, [...(byDay.get(event.date) ?? []), event]))

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Filtrar por categoría" className="flex flex-wrap gap-1.5">
          {[{ id: '', name: 'Todas' }, ...categories].map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setCategoryId(category.id)}
              aria-pressed={categoryId === category.id}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ${
                categoryId === category.id ? 'bg-primary text-white' : 'bg-white text-gray-700 ring-1 ring-gray-300 hover:bg-gray-50'
              }`}
            >
              {category.color && <span className="size-2.5 rounded-full" style={{ backgroundColor: category.color }} aria-hidden="true" />}
              {category.name}
            </button>
          ))}
        </div>
        {canCreateSchoolEvent(user) && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
          >
            <Plus className="size-4" aria-hidden="true" />
            Nuevo evento escolar
          </button>
        )}
      </div>

      {status === 'loading' && (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500">
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          Cargando eventos...
        </p>
      )}

      {status === 'error' && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm text-red-700">No se pudieron cargar los eventos. {error}</p>
          <button
            type="button"
            onClick={() => {
              setStatus('loading')
              setReloadKey((key) => key + 1)
            }}
            className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-100"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {status === 'ready' && events.length === 0 && (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
          <CalendarDays className="size-10 text-gray-400" aria-hidden="true" />
          <p className="mt-3 font-semibold text-gray-900">No hay eventos escolares próximos</p>
          <p className="mt-1 text-sm text-gray-500">Aquí aparecerán los eventos de la institución.</p>
        </div>
      )}

      {status === 'ready' &&
        [...byDay].map(([day, dayEvents]) => (
          <section key={day}>
            <h2 className="mb-2 text-sm font-semibold text-gray-700 first-letter:uppercase">{formatDateLabel(day)}</h2>
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
              {dayEvents.map((event) => (
                <li key={event.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <button type="button" onClick={() => setSelected(event)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                    <span className="mt-1.5 size-3 shrink-0 rounded-full" style={{ backgroundColor: event.color }} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block font-semibold break-words text-gray-900 hover:underline">{event.title}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                        <span>{event.time ?? 'Todo el día'}</span>
                        {event.end_date && <span>Hasta el {formatDateLabel(event.end_date, { weekday: false, year: false })}</span>}
                        {event.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="size-3" aria-hidden="true" />
                            {event.location}
                          </span>
                        )}
                        {event.category && <span>{event.category.name}</span>}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleAdded(event)}
                    disabled={busyId === event.id}
                    title={event.added ? 'Quitar de mi calendario' : undefined}
                    className={`flex shrink-0 items-center justify-center gap-1.5 self-start rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-60 sm:self-auto ${
                      event.added ? 'bg-green-50 text-green-700 hover:bg-green-100' : 'bg-primary text-white hover:bg-primary-dark'
                    }`}
                  >
                    {event.added ? <Check className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
                    {event.added ? 'Agregado' : 'Agregar'}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}

      <EventDetailModal item={selected} onClose={() => setSelected(null)} onChanged={reload} />
      <EventFormModal open={creating} onClose={() => setCreating(false)} onSaved={reload} />
    </div>
  )
}

export default SchoolEventsTab
