import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { getNotificationInfo } from '../../utils/notificationText.js'
import { formatDateTime, timeAgo } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'

// Foto de quien provocó la notificación, o una campana si la generó el sistema (actor = null)
export function NotificationAvatar({ actor }) {
  if (actor) return <Avatar name={actor.full_name || actor.username} src={actor.avatar_url} size="md" />
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-light text-link">
      <Bell className="size-5" aria-hidden="true" />
    </span>
  )
}

// Una notificación de la lista (campana y página /notificaciones). Las no leídas van resaltadas.
// Como en Instagram: tocar la fila lleva al enlace de la notificación (ej. la publicación), y tocar el
// nombre o la foto de quien la provocó lleva a su perfil.
// onSelect(notification): se llama con cualquiera de los dos clics, antes de navegar (marcarla como leída,
// cerrar el menú de la campana...).
//
// Un enlace no puede ir dentro de otro, así que el de la fila es una capa transparente (absolute inset-0)
// que cubre todo, y el nombre y la foto son enlaces aparte que quedan ENCIMA (relative z-10).
function NotificationItem({ notification, onSelect }) {
  const { text, link, parts, actorLink } = getNotificationInfo(notification)
  const unread = !notification.is_read
  const select = () => onSelect?.(notification)

  return (
    <li className={`relative flex items-start gap-3 px-4 py-3 hover:bg-white/[0.04] ${unread ? 'bg-primary-light/50' : ''}`}>
      {/* Enlace de toda la fila. aria-label: la frase completa para lectores de pantalla */}
      <Link
        to={link}
        onClick={select}
        aria-label={unread ? `${text} (sin leer)` : text}
        className="absolute inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      />

      {actorLink ? (
        // La foto no se anuncia aparte: el nombre de al lado lleva al mismo perfil
        <Link to={actorLink} onClick={select} tabIndex={-1} aria-hidden="true" className="relative z-10 shrink-0 rounded-full">
          <NotificationAvatar actor={notification.actor} />
        </Link>
      ) : (
        <NotificationAvatar actor={notification.actor} />
      )}

      <div className="min-w-0 flex-1">
        <p className={`text-sm break-words ${unread ? 'text-gray-900' : 'text-gray-700'}`}>
          {parts.before}
          {parts.name &&
            (actorLink ? (
              <Link to={actorLink} onClick={select} className="relative z-10 font-semibold text-gray-900 hover:underline">
                {parts.name}
              </Link>
            ) : (
              <span className="font-semibold text-gray-900">{parts.name}</span>
            ))}
          {parts.after}
        </p>
        <time
          dateTime={notification.created_at}
          title={formatDateTime(notification.created_at)}
          className={`text-xs ${unread ? 'font-medium text-link' : 'text-gray-500'}`}
        >
          {timeAgo(notification.created_at)}
        </time>
      </div>

      {unread && <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary" />}
    </li>
  )
}

export default NotificationItem
