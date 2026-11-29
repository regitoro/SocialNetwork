import { useCallback, useEffect, useRef, useState } from 'react'
import { Flag } from 'lucide-react'
import { formatDateTime } from '../../utils/timeAgo.js'
import { formatMessageTime } from '../../utils/chatDates.js'
import { MESSAGE_STATUS } from '../../constants/chat.js'
import { useClickOutside } from '../../hooks/useClickOutside.js'
import Avatar from '../ui/Avatar.jsx'
import { displayName } from '../../utils/username.js'

const LONG_PRESS_MS = 500

// Un mensaje en burbuja: los tuyos a la derecha (color principal) y los del otro a la izquierda.
// La burbuja mide según su texto (w-fit) hasta un 75 % del ancho; respeta los saltos de línea y parte las
// palabras muy largas (break-words) sin romper el diseño.
// - footer (opcional): texto o botón debajo ("Visto", "No se envió · Reintentar"...).
// - onReport (opcional, solo en mensajes del otro): "Reportar mensaje" al pasar el cursor (escritorio) o con una
//   pulsación larga (celular).
// - isFirst / isLast: posición dentro de una racha de mensajes seguidos de la misma persona. Dentro de la racha
//   hay menos espacio y solo el último lleva la "colita" de la burbuja.
// - sender (opcional, chat de grupo): { username, avatar_url } de quien lo envió. Su nombre va arriba del primer
//   mensaje de la racha y su avatar junto al último (como en WhatsApp); los demás dejan el hueco del avatar.
function MessageBubble({ message, isMine, footer, onReport, sender, isFirst = true, isLast = true }) {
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

  // Solo el último de la racha lleva la esquina "en punta" del lado de quien lo envió
  const tail = isLast ? (isMine ? 'rounded-br-md' : 'rounded-bl-md') : ''
  // Tuyos en el azul principal; los demás, gris elevado con un borde sutil
  const colors = isMine ? 'bg-primary text-white' : 'border border-line bg-white/[0.06] text-gray-900'

  return (
    // La fila ocupa todo el ancho: así el 75 % de la columna se calcula sobre el chat y no sobre el propio texto
    <div
      ref={containerRef}
      className={`group flex w-full items-end gap-2 ${isMine ? 'justify-end' : ''} ${isFirst ? 'mt-3' : 'mt-0.5'}`}
    >
      {sender && (
        <span className={`shrink-0 ${isLast ? '' : 'invisible'}`} aria-hidden="true">
          <Avatar name={sender.full_name || sender.username} src={sender.avatar_url} />
        </span>
      )}

      <div className={`flex max-w-[75%] min-w-0 flex-col ${isMine ? 'items-end' : 'items-start'}`}>
        {sender && isFirst && <p className="mb-0.5 px-1 text-xs font-semibold text-gray-600">{displayName(sender)}</p>}
        <div
          {...pressHandlers}
          className={`w-fit max-w-full rounded-2xl px-3.5 py-2 ${colors} ${tail} ${sending ? 'opacity-70' : ''} ${
            failed ? 'opacity-60' : ''
          } ${onReport ? '[-webkit-touch-callout:none]' : ''}`}
        >
          <p className="text-sm break-words whitespace-pre-wrap">{message.content}</p>
          <time
            dateTime={message.created_at}
            title={formatDateTime(message.created_at)}
            className={`mt-0.5 block text-right text-[11px] whitespace-nowrap ${isMine ? 'text-white/70' : 'text-gray-500'}`}
          >
            {formatMessageTime(message.created_at)}
          </time>
        </div>
        {footer && <div className="mt-1 px-1 text-xs">{footer}</div>}
      </div>

      {onReport && (
        <button
          type="button"
          onClick={() => {
            setShowActions(false)
            onReport(message)
          }}
          title="Reportar mensaje"
          className={`flex shrink-0 items-center gap-1 self-center rounded-full px-2 py-1 text-xs font-medium text-gray-500 transition-opacity hover:bg-red-500/10 hover:text-red-600 focus-visible:opacity-100 ${
            showActions ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          <Flag className="size-3.5" aria-hidden="true" />
          <span className={showActions ? '' : 'sr-only'}>Reportar mensaje</span>
        </button>
      )}
    </div>
  )
}

export default MessageBubble
