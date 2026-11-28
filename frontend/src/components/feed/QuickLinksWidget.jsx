import { Link } from 'react-router-dom'
import { CalendarCheck, Heart, LandPlot, UsersRound } from 'lucide-react'
import { CALENDAR_PATH } from '../../constants/calendar.js'
import { GROUPS_PATH } from '../../constants/groups.js'
import { MARKETPLACE_PATH } from '../../constants/marketplace.js'
import { SPORTS_TABS, sportsPath } from '../../constants/sports.js'
import Card from '../ui/Card.jsx'

// Accesos directos a lo que más se hace fuera del Feed. Cada uno con el color de su sección.
const LINKS = [
  { label: 'Mis tareas', hint: 'Calendario', to: CALENDAR_PATH, icon: CalendarCheck, accent: 'calendar' },
  { label: 'Mis grupos', hint: 'Equipos', to: GROUPS_PATH, icon: UsersRound, accent: 'groups' },
  { label: 'Apartar cancha', hint: 'Deportes', to: sportsPath(SPORTS_TABS.COURTS), icon: LandPlot, accent: 'sports' },
  { label: 'Guardados', hint: 'Marketplace', to: `${MARKETPLACE_PATH}?tab=guardados`, icon: Heart, accent: 'market' },
]

// Widget del Feed: cuadrícula 2 × 2 de accesos rápidos
function QuickLinksWidget() {
  return (
    <Card as="nav" aria-label="Accesos rápidos" padding={false} className="p-2">
      <ul className="grid grid-cols-2 gap-1">
        {LINKS.map((link) => (
          <li key={link.label} data-accent={link.accent}>
            <Link
              to={link.to}
              className="group flex flex-col gap-3 rounded-[12px] p-3 transition-colors duration-200 hover:bg-white/[0.04]"
            >
              <span className="flex size-9 items-center justify-center rounded-[10px] border accent-soft accent-line accent-solid transition-transform duration-200 group-hover:-translate-y-0.5">
                <link.icon className="size-[18px]" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-semibold tracking-title text-gray-900">{link.label}</span>
                <span className="block text-xs text-gray-500">{link.hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export default QuickLinksWidget
