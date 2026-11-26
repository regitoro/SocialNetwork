import { useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import { X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useFriendRequests } from '../../context/FriendRequestsContext.jsx'
import { useChat } from '../../context/ChatContext.jsx'
import { useReports } from '../../context/ReportsContext.jsx'
import { usePendingUsers } from '../../context/PendingUsersContext.jsx'
import { useGroups } from '../../context/GroupsContext.jsx'
import { useSports } from '../../context/SportsContext.jsx'
import { NAV_BADGES, NAV_BADGE_LABELS, getNavItems, getNavPath } from '../../constants/navigation.js'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll.js'
import CountBadge from '../ui/CountBadge.jsx'
import Logo from './Logo.jsx'

// Menú lateral.
// - Escritorio (lg+): siempre visible, fijo debajo del Navbar.
// - Móvil/tablet: panel que entra desde la izquierda con fondo oscuro (open / onClose).
function Sidebar({ open, onClose }) {
  const { user } = useAuth()
  const items = getNavItems(user.role)
  const { unreadCount: friendRequestsCount } = useFriendRequests()
  const { unreadCount: chatUnreadCount } = useChat()
  const { pendingCount: pendingReportsCount } = useReports()
  const { pendingCount: pendingUsersCount } = usePendingUsers()
  const { unreadCount: groupsUnreadCount } = useGroups()
  const { pendingCount: pendingCourtRequests } = useSports()
  // Valor de cada contador del menú (item.badge)
  const badges = {
    [NAV_BADGES.FRIEND_REQUESTS]: friendRequestsCount,
    [NAV_BADGES.CHAT]: chatUnreadCount,
    [NAV_BADGES.ADMIN]: pendingReportsCount + pendingUsersCount,
    [NAV_BADGES.GROUPS]: groupsUnreadCount,
    [NAV_BADGES.SPORTS]: pendingCourtRequests,
  }

  // Con el panel abierto la página de atrás no hace scroll
  useLockBodyScroll(open)

  // Con el panel abierto, Escape lo cierra
  useEffect(() => {
    if (!open) return
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  return (
    <>
      {/* Fondo oscuro (solo móvil): al tocarlo se cierra el panel */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-gray-900/50 transition-opacity lg:hidden ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      <aside
        aria-label="Menú principal"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-gray-200 bg-white transition-[translate,visibility] duration-200
          lg:top-16 lg:z-20 lg:w-64 lg:visible lg:translate-x-0
          ${open ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}
      >
        {/* Encabezado del panel (solo móvil) */}
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-gray-200 px-4 lg:hidden">
          <Logo onClick={onClose} />
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú"
            className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3">
          <ul className="space-y-1">
            {items.map((item) => (
              <li key={item.label}>
                <NavLink
                  to={getNavPath(item, user)}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-primary-light text-primary'
                        : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
                    }`
                  }
                >
                  <item.icon className="size-5 shrink-0" aria-hidden="true" />
                  <span className="flex-1">{item.label}</span>
                  {item.badge && (
                    <CountBadge
                      count={badges[item.badge]}
                      label={`${badges[item.badge]} ${NAV_BADGE_LABELS[item.badge] ?? 'sin leer'}`}
                    />
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </>
  )
}

export default Sidebar
