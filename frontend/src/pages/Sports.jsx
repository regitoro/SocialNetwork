import { useSearchParams } from 'react-router-dom'
import { ClipboardCheck, ClipboardList, LayoutGrid, Trophy } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { useSports } from '../context/SportsContext.jsx'
import { SPORTS_TABS } from '../constants/sports.js'
import { canManageSports } from '../utils/permissions.js'
import PageHeader from '../components/PageHeader.jsx'
import Tabs from '../components/ui/Tabs.jsx'
import CountBadge from '../components/ui/CountBadge.jsx'
import GamesTab from '../components/sports/GamesTab.jsx'
import CourtsTab from '../components/sports/CourtsTab.jsx'
import MyReservationsTab from '../components/sports/MyReservationsTab.jsx'
import RequestsTab from '../components/sports/RequestsTab.jsx'

// Página /deportes (?tab=partidos | canchas | mis-apartados | solicitudes):
// - Partidos: próximos y resultados, con filtro por deporte (los responsables los crean y editan).
// - Canchas: cuadrícula semanal de cada cancha para apartar una hora libre.
// - Mis apartados: tus solicitudes y su estado.
// - Solicitudes (solo Administrador y Administrativo): aprobar o rechazar, y gestión de canchas.
function Sports() {
  const { user } = useAuth()
  const { pendingCount } = useSports()
  const [searchParams, setSearchParams] = useSearchParams()

  const tabs = [
    { id: SPORTS_TABS.GAMES, label: 'Partidos', icon: Trophy },
    { id: SPORTS_TABS.COURTS, label: 'Canchas', icon: LayoutGrid },
    { id: SPORTS_TABS.MINE, label: 'Mis apartados', icon: ClipboardList },
    ...(canManageSports(user)
      ? [
          {
            id: SPORTS_TABS.REQUESTS,
            label: 'Solicitudes',
            icon: ClipboardCheck,
            badge: <CountBadge count={pendingCount} label={`${pendingCount} solicitudes pendientes`} />,
          },
        ]
      : []),
  ]
  const requested = searchParams.get('tab')
  const tab = tabs.some((t) => t.id === requested) ? requested : SPORTS_TABS.GAMES

  return (
    <>
      <PageHeader
        title="Deportes"
        description="Partidos, resultados y apartado de canchas."
        filters={
          <Tabs
            label="Secciones de Deportes"
            tabs={tabs}
            active={tab}
            className=""
            onChange={(id) => setSearchParams(id === SPORTS_TABS.GAMES ? {} : { tab: id }, { replace: true })}
          />
        }
      />
      {tab === SPORTS_TABS.GAMES && <GamesTab />}
      {tab === SPORTS_TABS.COURTS && <CourtsTab />}
      {tab === SPORTS_TABS.MINE && <MyReservationsTab />}
      {tab === SPORTS_TABS.REQUESTS && <RequestsTab />}
    </>
  )
}

export default Sports
