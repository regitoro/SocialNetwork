import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Flag, LayoutDashboard, Mail, UsersRound } from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import CountBadge from '../components/ui/CountBadge.jsx'
import Tabs from '../components/ui/Tabs.jsx'
import StatsTab from '../components/admin/StatsTab.jsx'
import UsersTab from '../components/admin/UsersTab.jsx'
import ReportsTab from '../components/admin/ReportsTab.jsx'
import EmailsTab from '../components/admin/EmailsTab.jsx'
import { useReports } from '../context/ReportsContext.jsx'
import { usePendingUsers } from '../context/PendingUsersContext.jsx'
import { ADMIN_TABS } from '../constants/admin.js'

// Pestañas del panel. La activa se guarda en la URL (?tab=usuarios) para poder enlazarla.
const TABS = [
  { id: ADMIN_TABS.SUMMARY, label: 'Resumen', icon: LayoutDashboard },
  { id: ADMIN_TABS.USERS, label: 'Usuarios', icon: UsersRound },
  { id: ADMIN_TABS.REPORTS, label: 'Reportes', icon: Flag },
  { id: ADMIN_TABS.EMAILS, label: 'Correos simulados', icon: Mail },
]
const DEFAULT_TAB = TABS[0].id

// Página /admin (solo Administrador: ver App.jsx; el backend también lo exige en todo /api/admin).
function AdminPanel() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { pendingCount } = useReports()
  const { pendingCount: pendingUsers } = usePendingUsers()
  // "Reportes" lleva los reportes pendientes y "Usuarios" las cuentas por aprobar (los dos en tiempo real)
  const badges = {
    [ADMIN_TABS.REPORTS]: <CountBadge count={pendingCount} label={`${pendingCount} reportes pendientes`} />,
    [ADMIN_TABS.USERS]: <CountBadge count={pendingUsers} label={`${pendingUsers} cuentas por aprobar`} />,
  }
  const tabs = TABS.map((t) => (badges[t.id] ? { ...t, badge: badges[t.id] } : t))
  const tab = TABS.some((t) => t.id === searchParams.get('tab')) ? searchParams.get('tab') : DEFAULT_TAB

  // Las pestañas ya abiertas se quedan montadas (solo se ocultan): al volver a "Usuarios" se conservan
  // la búsqueda, los filtros y la página. Cada una pide sus datos la primera vez que se abre.
  const [visited, setVisited] = useState(() => new Set([tab]))
  if (!visited.has(tab)) setVisited(new Set(visited).add(tab)) // ajuste durante el render (patrón de React)

  return (
    <>
      <PageHeader
        title="Panel de administración"
        description="Estadísticas de la plataforma, gestión de usuarios, revisión de reportes y correos simulados."
        filters={
          <Tabs
            label="Secciones del panel"
            tabs={tabs}
            active={tab}
            className=""
            onChange={(id) => setSearchParams(id === DEFAULT_TAB ? {} : { tab: id }, { replace: true })}
          />
        }
      />

      {visited.has(ADMIN_TABS.SUMMARY) && (
        <div hidden={tab !== ADMIN_TABS.SUMMARY}>
          <StatsTab />
        </div>
      )}
      {visited.has(ADMIN_TABS.USERS) && (
        <div hidden={tab !== ADMIN_TABS.USERS}>
          <UsersTab />
        </div>
      )}
      {visited.has(ADMIN_TABS.REPORTS) && (
        <div hidden={tab !== ADMIN_TABS.REPORTS}>
          <ReportsTab />
        </div>
      )}
      {visited.has(ADMIN_TABS.EMAILS) && (
        <div hidden={tab !== ADMIN_TABS.EMAILS}>
          <EmailsTab />
        </div>
      )}
    </>
  )
}

export default AdminPanel
