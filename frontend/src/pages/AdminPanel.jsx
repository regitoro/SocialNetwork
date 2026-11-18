import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Flag, LayoutDashboard, UsersRound } from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import CountBadge from '../components/ui/CountBadge.jsx'
import Tabs from '../components/ui/Tabs.jsx'
import StatsTab from '../components/admin/StatsTab.jsx'
import UsersTab from '../components/admin/UsersTab.jsx'
import ReportsTab from '../components/admin/ReportsTab.jsx'
import { useReports } from '../context/ReportsContext.jsx'

// Pestañas del panel. La activa se guarda en la URL (?tab=usuarios) para poder enlazarla.
const TABS = [
  { id: 'resumen', label: 'Resumen', icon: LayoutDashboard },
  { id: 'usuarios', label: 'Usuarios', icon: UsersRound },
  { id: 'reportes', label: 'Reportes', icon: Flag },
]
const DEFAULT_TAB = TABS[0].id

// Página /admin (solo Administrador: ver App.jsx; el backend también lo exige en todo /api/admin).
function AdminPanel() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { pendingCount } = useReports()
  // La pestaña "Reportes" lleva el número de pendientes (en tiempo real)
  const tabs = TABS.map((t) =>
    t.id === 'reportes' ? { ...t, badge: <CountBadge count={pendingCount} label={`${pendingCount} pendientes`} /> } : t,
  )
  const tab = TABS.some((t) => t.id === searchParams.get('tab')) ? searchParams.get('tab') : DEFAULT_TAB

  // Las pestañas ya abiertas se quedan montadas (solo se ocultan): al volver a "Usuarios" se conservan
  // la búsqueda, los filtros y la página. Cada una pide sus datos la primera vez que se abre.
  const [visited, setVisited] = useState(() => new Set([tab]))
  if (!visited.has(tab)) setVisited(new Set(visited).add(tab)) // ajuste durante el render (patrón de React)

  return (
    <>
      <PageHeader title="Panel de administración" description="Estadísticas de la plataforma, gestión de usuarios y revisión de reportes." />

      <Tabs
        label="Secciones del panel"
        tabs={tabs}
        active={tab}
        onChange={(id) => setSearchParams(id === DEFAULT_TAB ? {} : { tab: id }, { replace: true })}
      />

      {visited.has('resumen') && (
        <div hidden={tab !== 'resumen'}>
          <StatsTab />
        </div>
      )}
      {visited.has('usuarios') && (
        <div hidden={tab !== 'usuarios'}>
          <UsersTab />
        </div>
      )}
      {visited.has('reportes') && (
        <div hidden={tab !== 'reportes'}>
          <ReportsTab />
        </div>
      )}
    </>
  )
}

export default AdminPanel
