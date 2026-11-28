import { Link } from 'react-router-dom'
import { profilePath } from '../../constants/users.js'
import { displayName } from '../../utils/username.js'

const NAME_SIZES = { xs: 'text-xs', sm: 'text-sm', md: 'text-base', lg: 'text-2xl' }
const HANDLE_SIZES = { xs: 'text-[11px]', sm: 'text-xs', md: 'text-sm', lg: 'text-base' }

// Cómo se muestra un usuario en toda la app: el NOMBRE COMPLETO como nombre principal y @usuario en gris.
// - layout="inline" (por defecto): en una línea, "Ana Martínez @ana.martinez" (se recortan si no caben).
// - layout="stacked": el @usuario debajo del nombre.
// - link (por defecto true): el nombre lleva al perfil. false si ya está dentro de otro enlace.
// - showUsername (por defecto true): false para mostrar solo el nombre.
// - size: xs | sm | md | lg. nameClassName: clases extra para el nombre (ej. el color sobre un fondo de color).
// <UserName user={post.author} />  ·  <UserName user={member.user} layout="stacked" />
function UserName({ user, layout = 'inline', link = true, showUsername = true, size = 'sm', className = '', nameClassName = '' }) {
  if (!user) return null
  const name = displayName(user)
  const nameClass = `truncate font-semibold text-gray-900 ${NAME_SIZES[size] ?? NAME_SIZES.sm} ${nameClassName}`
  const nameNode =
    link && user.username ? (
      <Link to={profilePath(user.username)} className={`${nameClass} hover:underline`} title={name}>
        {name}
      </Link>
    ) : (
      <span className={nameClass} title={name}>
        {name}
      </span>
    )
  const handle = showUsername && user.username && (
    <span className={`truncate text-gray-500 ${HANDLE_SIZES[size] ?? HANDLE_SIZES.sm}`}>@{user.username}</span>
  )

  if (layout === 'stacked') {
    return (
      <span className={`flex min-w-0 flex-col ${className}`}>
        {nameNode}
        {handle}
      </span>
    )
  }
  return (
    <span className={`inline-flex min-w-0 items-baseline gap-1.5 ${className}`}>
      {nameNode}
      {handle}
    </span>
  )
}

export default UserName
