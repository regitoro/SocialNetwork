import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarDays } from 'lucide-react'
import Card, { CardHeader } from '../ui/Card.jsx'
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
        <Card as="section" aria-labelledby="upcoming-events-title">
          <CardHeader
            icon={CalendarDays}
            accent="calendar"
            title="Próximos eventos"
            titleId="upcoming-events-title"
            action={
              <Link to={CALENDAR_PATH} className="shrink-0 text-[13px] font-medium text-link hover:underline">
                Ver calendario
              </Link>
            }
          />
          <UpcomingList items={items} onItemClick={(item) => navigate(calendarPath(item.date))} />
        </Card>
      </div>
    </div>
  )
}

export default UpcomingEvents
