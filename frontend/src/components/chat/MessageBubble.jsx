import { formatDateTime } from '../../utils/timeAgo.js'
import { formatMessageTime } from '../../utils/chatDates.js'
import { MESSAGE_STATUS } from '../../constants/chat.js'

// Un mensaje en burbuja: los tuyos a la derecha (color principal) y los del otro a la izquierda.
// Respeta los saltos de línea. footer (opcional): texto o botón debajo ("Visto", "No se envió · Reintentar"...).
function MessageBubble({ message, isMine, footer }) {
  const failed = message.status === MESSAGE_STATUS.FAILED
  const sending = message.status === MESSAGE_STATUS.SENDING

  return (
    <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
      <div
        className={`max-w-[80%] rounded-2xl px-3.5 py-2 sm:max-w-[70%] ${
          isMine ? 'rounded-br-md bg-primary text-white' : 'rounded-bl-md bg-gray-100 text-gray-900'
        } ${sending ? 'opacity-70' : ''} ${failed ? 'opacity-60' : ''}`}
      >
        <p className="text-sm break-words whitespace-pre-wrap">{message.content}</p>
        <time
          dateTime={message.created_at}
          title={formatDateTime(message.created_at)}
          className={`mt-0.5 block text-right text-[11px] ${isMine ? 'text-white/70' : 'text-gray-500'}`}
        >
          {formatMessageTime(message.created_at)}
        </time>
      </div>
      {footer && <div className="mt-1 px-1 text-xs">{footer}</div>}
    </div>
  )
}

export default MessageBubble
