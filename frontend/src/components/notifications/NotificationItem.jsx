import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { getNotificationInfo } from '../../utils/notificationText.js'
import { formatDateTime, timeAgo } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'

// Foto de quien provocó la notificación, o una campana si la generó el sistema (actor = null)
export function NotificationAvatar({ actor }) {
  if (actor) return <Avatar name={actor.username} src={actor.avatar_url} size="md" />
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary">
      <Bell className="size-5" aria-hidden="true" />
    </span>
  )
}

// Una notificación de la lista (campana y página /notificaciones). Las no leídas van resaltadas.
// onSelect(notification): se llama al hacer clic, antes de navegar (marcarla como leída, cerrar el menú...).
function NotificationItem({ notification, onSelect }) {
  const { text, link } = getNotificationInfo(notification)
  const unread = !notification.is_read

  return (
    <li>
      <Link
        to={link}
        onClick={() => onSelect?.(notification)}
        className={`flex items-start gap-3 px-4 py-3 hover:bg-gray-50 ${unread ? 'bg-primary-light/50' : ''}`}
      >
        <NotificationAvatar actor={notification.actor} />
        <div className="min-w-0 flex-1">
          <p className={`text-sm break-words ${unread ? 'font-medium text-gray-900' : 'text-gray-700'}`}>{text}</p>
          <time
            dateTime={notification.created_at}
            title={formatDateTime(notification.created_at)}
            className={`text-xs ${unread ? 'font-medium text-primary' : 'text-gray-500'}`}
          >
            {timeAgo(notification.created_at)}
          </time>
        </div>
        {unread && (
          <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary">
            <span className="sr-only">Sin leer</span>
          </span>
        )}
      </Link>
    </li>
  )
}

export default NotificationItem
