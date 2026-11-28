import { useCallback, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, LogOut, ShieldAlert, UserRound } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { useClickOutside } from '../../hooks/useClickOutside.js'
import { profilePath } from '../../constants/users.js'
import { MODERATION_PATH } from '../../constants/moderation.js'
import Avatar from '../ui/Avatar.jsx'
import { displayName } from '../../utils/username.js'

const ITEM_CLASS =
  'flex w-full items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100'

// Menú desplegable del usuario (esquina superior derecha).
function UserMenu() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  const close = useCallback(() => setOpen(false), [])
  useClickOutside(containerRef, close, open)

  // Al cerrar sesión, ProtectedRoute detecta que ya no hay usuario y manda a /login
  const handleLogout = () => {
    close()
    logout()
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Menú de usuario"
        className="flex items-center gap-2 rounded-full p-1 hover:bg-gray-100 md:rounded-lg md:pr-2"
      >
        <Avatar name={user.full_name || user.username} src={user.avatar_url} />
        <span className="hidden max-w-32 text-left md:block">
          <span className="block truncate text-sm font-semibold text-gray-900">{displayName(user)}</span>
          <span className="block truncate text-xs text-gray-500">{user.role}</span>
        </span>
        <ChevronDown className="hidden size-4 text-gray-500 md:block" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-xl border border-gray-200 bg-surface py-1 shadow-lg"
        >
          <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
            <Avatar name={user.full_name || user.username} src={user.avatar_url} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-900">{displayName(user)}</p>
              <p className="truncate text-xs text-gray-500">@{user.username}</p>
              <p className="truncate text-xs text-gray-500">{user.email}</p>
              <span className="mt-1 inline-block rounded-full bg-primary-light px-2 py-0.5 text-xs font-medium text-link">
                {user.role}
              </span>
            </div>
          </div>

          <Link to={profilePath(user.username)} role="menuitem" onClick={close} className={ITEM_CLASS}>
            <UserRound className="size-4" aria-hidden="true" />
            Mi perfil
          </Link>
          <Link to={MODERATION_PATH} role="menuitem" onClick={close} className={ITEM_CLASS}>
            <ShieldAlert className="size-4" aria-hidden="true" />
            Avisos de moderación
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            className={`${ITEM_CLASS} text-red-600 hover:bg-red-50`}
          >
            <LogOut className="size-4" aria-hidden="true" />
            Cerrar sesión
          </button>
        </div>
      )}
    </div>
  )
}

export default UserMenu
