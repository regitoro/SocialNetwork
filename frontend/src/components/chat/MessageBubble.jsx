import { useCallback, useEffect, useRef, useState } from 'react'
import { Flag } from 'lucide-react'
import { formatDateTime } from '../../utils/timeAgo.js'
import { formatMessageTime } from '../../utils/chatDates.js'
import { MESSAGE_STATUS } from '../../constants/chat.js'
import { useClickOutside } from '../../hooks/useClickOutside.js'
import Avatar from '../ui/Avatar.jsx'

const LONG_PRESS_MS = 500

// Un mensaje en burbuja: los tuyos a la derecha (color principal) y los del otro a la izquierda.
// Respeta los saltos de línea. footer (opcional): texto o botón debajo ("Visto", "No se envió · Reintentar"...).
// onReport (opcional, solo en mensajes del otro): muestra "Reportar mensaje" al pasar el cursor (escritorio)
// o con una pulsación larga (celular).
// sender (opcional, chat de grupo): { username, avatar_url } de quien lo envió; se muestra su avatar a la izquierda
// y su nombre arriba de la burbuja. showSender=false: mismo remitente que el mensaje anterior (solo el espacio).
function MessageBubble({ message, isMine, footer, onReport, sender, showSender = true }) {
  const failed = message.status === MESSAGE_STATUS.FAILED
  const sending = message.status === MESSAGE_STATUS.SENDING

  // En celular no hay "pasar el cursor": una pulsación larga deja visible la opción hasta tocar fuera
  const [showActions, setShowActions] = useState(false)
  const containerRef = useRef(null)
  const pressTimerRef = useRef(null)
  const hideActions = useCallback(() => setShowActions(false), [])
  useClickOutside(containerRef, hideActions, showActions)
  useEffect(() => () => clearTimeout(pressTimerRef.current), [])

  const startPress = () => {
    clearTimeout(pressTimerRef.current)
    pressTimerRef.current = setTimeout(() => setShowActions(true), LONG_PRESS_MS)
  }
  const cancelPress = () => clearTimeout(pressTimerRef.current)

  const pressHandlers = onReport
    ? { onTouchStart: startPress, onTouchEnd: cancelPress, onTouchMove: cancelPress, onTouchCancel: cancelPress }
    : {}

  const bubble = (
    <div ref={containerRef} className={`group flex min-w-0 flex-1 flex-col ${isMine ? 'items-end' : 'items-start'}`}>
      {sender && showSender && <p className="mb-0.5 px-1 text-xs font-semibold text-gray-600">{sender.username}</p>}
      <div className={`flex max-w-full items-center gap-1 ${isMine ? 'justify-end' : ''}`}>
        <div
          {...pressHandlers}
          className={`max-w-[80%] rounded-2xl px-3.5 py-2 sm:max-w-[70%] ${
            isMine ? 'rounded-br-md bg-primary text-white' : 'rounded-bl-md bg-gray-100 text-gray-900'
          } ${sending ? 'opacity-70' : ''} ${failed ? 'opacity-60' : ''} ${onReport ? '[-webkit-touch-callout:none]' : ''}`}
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
        {onReport && (
          <button
            type="button"
            onClick={() => {
              setShowActions(false)
              onReport(message)
            }}
            title="Reportar mensaje"
            className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-gray-500 transition-opacity hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 ${
              showActions ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            <Flag className="size-3.5" aria-hidden="true" />
            <span className={showActions ? '' : 'sr-only'}>Reportar mensaje</span>
          </button>
        )}
      </div>
      {footer && <div className="mt-1 px-1 text-xs">{footer}</div>}
    </div>
  )

  if (!sender) return bubble
  // Chat de grupo: el avatar va a la altura del nombre (o un espacio vacío si es del mismo remitente)
  return (
    <div className="flex items-start gap-2">
      <span className={`mt-0.5 shrink-0 ${showSender ? '' : 'invisible'}`} aria-hidden="true">
        <Avatar name={sender.username} src={sender.avatar_url} />
      </span>
      {bubble}
    </div>
  )
}

export default MessageBubble
