import { useCallback, useState } from 'react'
import { Plus } from 'lucide-react'
import * as calendarApi from '../../api/calendar.js'
import CalendarView from './CalendarView.jsx'
import EventDetailModal from './EventDetailModal.jsx'
import EventFormModal from './EventFormModal.jsx'

// Pestaña "Calendario" de un grupo: sus eventos en CalendarView y "Nuevo evento" si permissions.can_create_events
// (admins del grupo con rol Docente o Administrativo, y el Administrador; lo calcula el backend).
// Los eventos del grupo también aparecen solos en "Mi calendario" de cada miembro.
function GroupCalendar({ groupId, permissions }) {
  const [refreshKey, setRefreshKey] = useState(0)
  const [selected, setSelected] = useState(null)
  const [creating, setCreating] = useState(false)
  const refresh = useCallback(() => setRefreshKey((key) => key + 1), [])

  const fetchItems = useCallback((range) => calendarApi.getEvents({ ...range, groupId }), [groupId])

  return (
    <>
      {permissions.can_create_events && (
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark"
          >
            <Plus className="size-4" aria-hidden="true" />
            Nuevo evento
          </button>
        </div>
      )}
      <CalendarView fetchItems={fetchItems} refreshKey={refreshKey} onItemClick={setSelected} />
      <EventDetailModal item={selected} onClose={() => setSelected(null)} onChanged={refresh} />
      <EventFormModal open={creating} groupId={groupId} onClose={() => setCreating(false)} onSaved={refresh} />
    </>
  )
}

export default GroupCalendar
