import { useCallback, useState } from 'react'
import { Plus } from 'lucide-react'
import * as calendarApi from '../../api/calendar.js'
import CalendarView from './CalendarView.jsx'
import EventDetailModal from './EventDetailModal.jsx'
import EventFormModal from './EventFormModal.jsx'
import Button from '../ui/Button.jsx'

// Pestaña "Calendario" de un grupo: sus eventos en CalendarView y "Nuevo evento" si permissions.can_create_events
// (cualquier admin del grupo y el Administrador; lo calcula el backend).
// Los eventos del grupo también aparecen solos en "Mi calendario" de cada miembro.
function GroupCalendar({ groupId, permissions }) {
  const [refreshKey, setRefreshKey] = useState(0)
  const [selected, setSelected] = useState(null)
  const [creating, setCreating] = useState(false)
  const refresh = useCallback(() => setRefreshKey((key) => key + 1), [])

  const fetchItems = useCallback((range) => calendarApi.getEvents({ ...range, groupId }), [groupId])

  return (
    <>
      <CalendarView
        fetchItems={fetchItems}
        refreshKey={refreshKey}
        onItemClick={setSelected}
        actions={
          permissions.can_create_events && (
            <Button size="sm" icon={Plus} onClick={() => setCreating(true)} className="h-9">
              Agregar evento
            </Button>
          )
        }
      />
      <EventDetailModal item={selected} onClose={() => setSelected(null)} onChanged={refresh} />
      <EventFormModal open={creating} groupId={groupId} onClose={() => setCreating(false)} onSaved={refresh} />
    </>
  )
}

export default GroupCalendar
