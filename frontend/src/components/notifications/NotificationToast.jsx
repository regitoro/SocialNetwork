import { useNavigate } from 'react-router-dom'
import { useNotifications } from '../../context/NotificationsContext.jsx'
import { TOAST_DURATION_MS } from '../../constants/notifications.js'
import { getNotificationInfo } from '../../utils/notificationText.js'
import Toast from '../ui/Toast.jsx'
import { NotificationAvatar } from './NotificationItem.jsx'

// Aviso flotante cuando llega una notificación nueva por Socket.IO. Al tocarlo la marca como leída y
// lleva a su enlace. Se monta una vez en MainLayout.
function NotificationToast() {
  const { incoming, dismissIncoming, markAsRead } = useNotifications()
  const navigate = useNavigate()

  if (!incoming) return null
  const { text, link } = getNotificationInfo(incoming)

  const handleClick = () => {
    markAsRead(incoming)
    dismissIncoming()
    navigate(link)
  }

  return (
    // key: si llega otra mientras se ve esta, el aviso se reemplaza y su tiempo empieza de cero
    <Toast key={incoming.id} onClose={dismissIncoming} onClick={handleClick} duration={TOAST_DURATION_MS}>
      <NotificationAvatar actor={incoming.actor} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium break-words text-gray-900">{text}</span>
        <span className="block text-xs text-gray-500">Toca para ver</span>
      </span>
    </Toast>
  )
}

export default NotificationToast
