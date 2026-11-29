import { Link } from 'react-router-dom'
import { profilePath } from '../../constants/users.js'
import Avatar from '../ui/Avatar.jsx'
import UserName from '../ui/UserName.jsx'

// Un usuario con sus acciones. user: { username, full_name, role, avatar_url }. children: las acciones (ej. <FriendButton />).
// highlight: resaltado (ej. una solicitud nueva que no habías visto), con el acento de la sección.
// variant:
// - 'row' (por defecto): fila dentro de una lista (miembros de un grupo...): avatar, nombre, rol y acciones a la derecha.
// - 'card': tarjeta para una cuadrícula (página /amigos): avatar y nombre arriba, acciones abajo.
function UserListItem({ user, subtitle, highlight = false, variant = 'row', children }) {
  const meta = (
    <p className="truncate text-sm text-gray-500">
      {user.role}
      {subtitle && <span> · {subtitle}</span>}
    </p>
  )

  if (variant === 'card') {
    return (
      <li
        className={`relative flex flex-col gap-4 rounded-[var(--radius-card)] border p-5 transition-colors duration-200 ${
          highlight ? 'accent-line accent-soft' : 'border-line bg-surface hover:border-line-strong'
        }`}
      >
        {highlight && (
          <span className="absolute top-4 right-4 size-2 rounded-full accent-fill" aria-hidden="true">
            <span className="sr-only">Nueva</span>
          </span>
        )}
        <Link to={profilePath(user.username)} className="flex min-w-0 items-center gap-3 rounded-[var(--radius-control)]">
          <Avatar name={user.full_name || user.username} src={user.avatar_url} size="md" />
          <div className="min-w-0">
            <UserName user={user} link={false} layout="stacked" className="max-w-full" />
          </div>
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          {meta}
          {children}
        </div>
      </li>
    )
  }

  return (
    <li
      className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${highlight ? 'accent-soft' : ''}`}
    >
      <Link to={profilePath(user.username)} className="flex min-w-0 items-center gap-3 hover:opacity-80">
        <Avatar name={user.full_name || user.username} src={user.avatar_url} size="md" />
        <div className="min-w-0">
          <UserName user={user} link={false} size="md" className="max-w-full" />
          {meta}
        </div>
      </Link>
      {children}
    </li>
  )
}

export default UserListItem
