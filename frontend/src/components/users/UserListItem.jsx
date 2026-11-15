import { Link } from 'react-router-dom'
import { profilePath } from '../../constants/users.js'
import Avatar from '../ui/Avatar.jsx'

// Una fila de usuario: avatar, username y rol (con enlace al perfil) y, a la derecha, sus acciones.
// user: { username, role, avatar_url }. children: las acciones (ej. <FriendButton />).
// highlight: fondo resaltado (ej. una solicitud nueva que no habías visto).
function UserListItem({ user, subtitle, highlight = false, children }) {
  return (
    <li
      className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
        highlight ? 'bg-primary-light/50' : ''
      }`}
    >
      <Link to={profilePath(user.username)} className="flex min-w-0 items-center gap-3 hover:opacity-80">
        <Avatar name={user.username} src={user.avatar_url} size="md" />
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{user.username}</p>
          <p className="truncate text-sm text-gray-500">
            {user.role}
            {subtitle && <span> · {subtitle}</span>}
          </p>
        </div>
      </Link>
      {children}
    </li>
  )
}

export default UserListItem
