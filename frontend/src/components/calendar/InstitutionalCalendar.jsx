import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Plus, Printer } from 'lucide-react'
import * as calendarApi from '../../api/calendar.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { canCreateSchoolEvent } from '../../utils/permissions.js'
import { institutionalPrintPath } from '../../constants/calendar.js'
import { monthOf, today } from '../../utils/calendarDates.js'
import CalendarView from './CalendarView.jsx'
import EventDetailModal from './EventDetailModal.jsx'
import EventFormModal from './EventFormModal.jsx'
import Button from '../ui/Button.jsx'
import FilterChip from '../ui/FilterChip.jsx'

// Pestaña "Calendario institucional" de /calendario: TODOS los eventos escolares (group_id = null) en el mismo
// CalendarView que "Mi calendario", pidiendo solo el rango visible (GET /calendar/events?from=&to=, cada uno con
// added). Se pueden filtrar por categoría.
// - Todos: al tocar un evento se abre el detalle con "Agregar a mi calendario" / "Quitar de mi calendario"; después
//   solo se actualiza ese evento (el ✓ de added), sin recargar el calendario.
// - Administrativo y Administrador: al tocar un día se abre el formulario para crear un evento institucional en esa
//   fecha; en el detalle editan o borran según can_edit (lo calcula el backend).
// onChanged(): algo cambió (para que "Mi calendario" se vuelva a cargar).
function InstitutionalCalendar({ initialDate, onChanged }) {
  const { user } = useAuth()
  const canCreate = canCreateSchoolEvent(user)
  const calendarRef = useRef(null)
  const [categories, setCategories] = useState([])
  const [categoryId, setCategoryId] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [selected, setSelected] = useState(null)
  const [newEventDate, setNewEventDate] = useState(null) // fecha del evento nuevo ('' = hoy); null = cerrado
  // Mes visible en el calendario ('YYYY-MM'): "Descargar / Imprimir" abre la vista de impresión de ese mes
  const [visibleMonth, setVisibleMonth] = useState(() => monthOf(initialDate ?? today()))

  useEffect(() => {
    calendarApi.getCategories().then(setCategories, () => {})
  }, [])

  // Cambia con el filtro: CalendarView recibe otra función y vuelve a pedir el rango visible
  const fetchItems = useCallback((range) => calendarApi.getEvents({ ...range, categoryId }), [categoryId])

  // Crear, editar o borrar: se vuelve a pedir lo visible
  const reload = useCallback(() => {
    setRefreshKey((key) => key + 1)
    onChanged?.()
  }, [onChanged])

  // Agregar o quitar de mi calendario: solo cambia ese evento
  const updated = useCallback(
    (changes) => {
      calendarRef.current?.updateItem(changes)
      onChanged?.()
    },
    [onChanged],
  )

  return (
    <>
      {/* Filtro por categoría: chips con el punto de su color */}
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="Filtrar por categoría" className="flex flex-wrap gap-1.5">
          {[{ id: '', name: 'Todas' }, ...categories].map((category) => (
            <FilterChip
              key={category.id}
              active={categoryId === category.id}
              onClick={() => setCategoryId(category.id)}
              dot={category.color}
            >
              {category.name}
            </FilterChip>
          ))}
        </div>
        <p className="flex flex-wrap items-center gap-x-1 text-xs text-gray-500">
          Toca un evento para agregarlo a tu calendario; los que ya agregaste llevan
          <Check className="size-3.5 text-gray-700" strokeWidth={3} aria-label="una palomita" />.
          {canCreate && ' Toca un día para crear uno.'}
        </p>
      </div>

      <CalendarView
        ref={calendarRef}
        fetchItems={fetchItems}
        refreshKey={refreshKey}
        initialDate={initialDate}
        onItemClick={setSelected}
        onDateClick={canCreate ? setNewEventDate : undefined}
        onMonthChange={setVisibleMonth}
        actions={
          <>
            {/* Para todos: hoja tamaño carta del mes visible, para imprimir o guardar como PDF */}
            <Button as={Link} to={institutionalPrintPath(visibleMonth)} variant="secondary" size="sm" icon={Printer} className="h-9">
              Imprimir
            </Button>
            {canCreate && (
              <Button size="sm" icon={Plus} onClick={() => setNewEventDate(initialDate ?? '')} className="h-9">
                Agregar evento
              </Button>
            )}
          </>
        }
      />

      <EventDetailModal item={selected} onClose={() => setSelected(null)} onChanged={reload} onUpdated={updated} />
      <EventFormModal
        open={newEventDate !== null}
        initialDate={newEventDate || undefined}
        onClose={() => setNewEventDate(null)}
        onSaved={reload}
      />
    </>
  )
}

export default InstitutionalCalendar
