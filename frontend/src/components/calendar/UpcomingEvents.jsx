import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarDays } from 'lucide-react'
import * as calendarApi from '../../api/calendar.js'
import { CALENDAR_PATH, UPCOMING_DAYS, calendarPath } from '../../constants/calendar.js'
import UpcomingList from './UpcomingList.jsx'

const SHOWN = 3

// Bloque "Próximos eventos" del Feed: los 3 siguientes elementos de tu calendario (de hoy a 7 días).
// No se muestra si no hay nada o si falla (es un extra del Feed). Tocar uno abre /calendario en esa fecha.
function UpcomingEvents() {
  const navigate = useNavigate()
  const [items, setItems] = useState([])

  useEffect(() => {
    let cancelled = false
    calendarApi.getUpcoming(UPCOMING_DAYS).then(
      (list) => !cancelled && setItems(list.slice(0, SHOWN)),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [])

  if (items.length === 0) return null

  // .reveal (index.css): crece y aparece suave en lugar de empujar el Feed de golpe
  return (
    <div className="reveal">
      <div>
        <div className="pb-4">
    <section className="rounded-xl border border-gray-200 bg-surface p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold text-gray-900">
          <CalendarDays className="size-4 text-link" aria-hidden="true" />
          Próximos eventos
        </h2>
        <Link to={CALENDAR_PATH} className="text-sm font-medium text-link hover:underline">
          Ver calendario
        </Link>
      </div>
      <UpcomingList items={items} onItemClick={(item) => navigate(calendarPath(item.date))} />
    </section>
        </div>
      </div>
    </div>
  )
}

export default UpcomingEvents
