import { Link } from 'react-router-dom'
import { profilePath } from '../../constants/users.js'
import Avatar from '../ui/Avatar.jsx'
import { displayName } from '../../utils/username.js'

// Avatar, nombre completo y @usuario del solicitante de un apartado, como enlace a su perfil (/u/:username).
// user: { username, full_name, avatar_url, role? }. size: el de Avatar. showRole: agrega el rol debajo (en el detalle).
// className: para los colores del texto (ej. blanco dentro de un bloque de la cuadrícula).
function RequesterLink({ user, size = 'xs', showRole = false, className = 'text-gray-800', onClick }) {
  if (!user) return null
  return (
    <Link
      to={profilePath(user.username)}
      onClick={onClick}
      className={`relative z-10 inline-flex max-w-full min-w-0 items-center gap-1.5 hover:underline ${className}`}
      title={`Ver el perfil de ${displayName(user)} (@${user.username})`}
    >
      <Avatar name={user.full_name || user.username} src={user.avatar_url} size={size} />
      <span className="min-w-0">
        <span className="block truncate font-medium">{displayName(user)}</span>
        <span className="block truncate text-[11px] opacity-75">@{user.username}</span>
        {showRole && user.role && <span className="block truncate text-xs font-normal text-gray-500">{user.role}</span>}
      </span>
    </Link>
  )
}

export default RequesterLink
