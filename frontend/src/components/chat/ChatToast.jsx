import { useNavigate } from 'react-router-dom'
import { useChat } from '../../context/ChatContext.jsx'
import { chatPath } from '../../constants/chat.js'
import { TOAST_DURATION_MS } from '../../constants/notifications.js'
import Avatar from '../ui/Avatar.jsx'
import Toast from '../ui/Toast.jsx'
import { displayName } from '../../utils/username.js'

// Aviso flotante "{username}: {mensaje}" cuando llega un mensaje de una conversación que no estás viendo.
// Al tocarlo abre esa conversación. Se monta una vez en MainLayout.
function ChatToast() {
  const { incoming, dismissIncoming } = useChat()
  const navigate = useNavigate()

  if (!incoming) return null
  const { conversationId, message, otherUser } = incoming

  const handleClick = () => {
    dismissIncoming()
    navigate(chatPath(conversationId))
  }

  return (
    // key: si llega otro mensaje mientras se ve este, el aviso se reemplaza y su tiempo empieza de cero
    <Toast key={message.id} onClose={dismissIncoming} onClick={handleClick} duration={TOAST_DURATION_MS}>
      <Avatar name={otherUser.full_name || otherUser.username} src={otherUser.avatar_url} size="md" />
      <span className="min-w-0 flex-1 text-sm">
        <span className="block font-semibold text-gray-900">{displayName(otherUser)}</span>
        <span className="line-clamp-2 break-words text-gray-700">{message.content}</span>
      </span>
    </Toast>
  )
}

export default ChatToast
