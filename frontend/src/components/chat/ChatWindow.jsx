import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowLeft, Ban, Loader2, MessageCircleOff, MessagesSquare, RefreshCw } from 'lucide-react'
import { CHAT_KINDS, CHAT_PATH, MESSAGE_GROUP_GAP_MS, MESSAGE_STATUS } from '../../constants/chat.js'
import { REPORT_TARGETS } from '../../constants/reports.js'
import { profilePath } from '../../constants/users.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useChat } from '../../context/ChatContext.jsx'
import { useChatMessages } from '../../hooks/useChatMessages.js'
import { formatDayLabel, isSameDay } from '../../utils/chatDates.js'
import Avatar from '../ui/Avatar.jsx'
import ReportDialog from '../ui/ReportDialog.jsx'
import MessageBubble from './MessageBubble.jsx'
import MessageInput from './MessageInput.jsx'
import ProductBar from './ProductBar.jsx'
import { displayName } from '../../utils/username.js'
import UserName from '../ui/UserName.jsx'

const NEAR_BOTTOM_PX = 80 // "estás al final" si faltan menos de 80 px
const LOAD_OLDER_PX = 120 // se piden los anteriores al acercarse a menos de 120 px del inicio

// Botón "regresar a la lista" (solo en celular: en escritorio la lista está siempre a la izquierda)
// ¿b sigue la racha de a? Mismo remitente, mismo día y menos de MESSAGE_GROUP_GAP_MS entre los dos
function sameRun(a, b) {
  if (!a || !b || a.sender_id !== b.sender_id || !isSameDay(a.created_at, b.created_at)) return false
  return new Date(b.created_at) - new Date(a.created_at) < MESSAGE_GROUP_GAP_MS
}

function BackToList() {
  return (
    <Link to={CHAT_PATH} aria-label="Volver a las conversaciones" className="rounded-full p-2 text-gray-600 hover:bg-white/[0.06] lg:hidden">
      <ArrowLeft className="size-5" aria-hidden="true" />
    </Link>
  )
}

// Un chat abierto: mensajes con separadores por día y la caja de texto. Sirve para los dos tipos de chat:
// - kind=CHAT_KINDS.PRIVATE, chatId=id de la conversación (/chat/:id): encabezado con el otro usuario,
//   "escribiendo...", "Enviado"/"Visto" y aviso si ya no puedes escribirle.
// - kind=CHAT_KINDS.GROUP, chatId=id del grupo (pestaña "Chat" de /equipos/:id): sin encabezado (lo pone la
//   página del grupo) y cada mensaje ajeno muestra el avatar y el nombre de quien lo envió.
// Marketplace: si la conversación tiene marketplace_post, arriba de los mensajes va la barra del producto. Si se
// llega con location.state.draft (botón "Contactar al vendedor"), ese texto queda escrito en la caja, sin enviar.
// Los datos viven en useChatMessages; aquí solo se maneja el scroll y se pinta.
function ChatWindow({ kind = CHAT_KINDS.PRIVATE, chatId }) {
  const isGroup = kind === CHAT_KINDS.GROUP
  const { user } = useAuth()
  const { setActiveConversationId, rememberConversation } = useChat()
  const scrollRef = useRef(null)
  // Qué hacer con el scroll después del próximo cambio de la lista: { type: 'bottom' } | { type: 'keep', fromBottom }
  const scrollActionRef = useRef(null)
  const [showNewButton, setShowNewButton] = useState(false)
  const [reportingId, setReportingId] = useState(null) // id del mensaje que se va a reportar
  // Borrador que manda "Contactar al vendedor". Se lee una sola vez y se quita del historial: así al recargar o
  // volver a esta conversación no se vuelve a escribir.
  const location = useLocation()
  const navigate = useNavigate()
  const [draft] = useState(() => (isGroup ? '' : (location.state?.draft ?? '')))
  useEffect(() => {
    if (location.state?.draft) navigate(location.pathname, { replace: true, state: null })
  }, [location.state, location.pathname, navigate])

  const isNearBottom = () => {
    const el = scrollRef.current
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX
  }

  // Se llama justo ANTES de que cambie la lista (ver useChatMessages)
  const handleBeforeChange = (change) => {
    const el = scrollRef.current
    if (change === 'initial' || change === 'mine') {
      scrollActionRef.current = { type: 'bottom' }
    } else if (change === 'older' && el) {
      // Se guarda la distancia al FINAL: al agregar arriba, esa distancia no cambia → la vista no salta
      scrollActionRef.current = { type: 'keep', fromBottom: el.scrollHeight - el.scrollTop }
    } else if (change === 'incoming') {
      if (isNearBottom()) scrollActionRef.current = { type: 'bottom' }
      else setShowNewButton(true) // estabas leyendo arriba: no se te mueve la vista
    }
  }

  const chat = useChatMessages(kind, chatId, { onBeforeChange: handleBeforeChange })
  const { conversation, messages } = chat

  // Aplica el scroll pendiente después de pintar la lista nueva (antes de que el navegador la muestre)
  useLayoutEffect(() => {
    const el = scrollRef.current
    const action = scrollActionRef.current
    if (!el || !action) return
    el.scrollTop = action.type === 'bottom' ? el.scrollHeight : el.scrollHeight - action.fromBottom
    scrollActionRef.current = null
  }, [messages, chat.status])

  // Si los mensajes no alcanzan a llenar la ventana no hay scroll para "subir": se piden los anteriores solos
  const { status, hasOlder, loadingOlder, olderError, loadOlder } = chat
  useEffect(() => {
    const el = scrollRef.current
    if (status === 'ready' && el && hasOlder && !loadingOlder && !olderError && el.scrollHeight <= el.clientHeight) {
      loadOlder()
    }
  }, [status, messages, hasOlder, loadingOlder, olderError, loadOlder])

  // Chat privado: ChatContext sabe qué conversación estás viendo (para no mostrar el aviso flotante de sus
  // mensajes) y guarda al otro usuario
  useEffect(() => {
    if (isGroup) return
    setActiveConversationId(chatId)
    return () => setActiveConversationId(null)
  }, [isGroup, chatId, setActiveConversationId])

  useEffect(() => {
    if (conversation) rememberConversation(conversation)
  }, [conversation, rememberConversation])

  const handleScroll = () => {
    const el = scrollRef.current
    if (el.scrollTop < LOAD_OLDER_PX && hasOlder && !loadingOlder && !olderError) loadOlder()
    if (isNearBottom()) setShowNewButton(false)
  }

  const scrollToBottom = () => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
    setShowNewButton(false)
  }

  if (status === 'loading') {
    return (
      <div className="flex flex-1 items-center justify-center" aria-busy="true">
        <Loader2 className="size-8 animate-spin text-gray-400" aria-hidden="true" />
        <span className="sr-only">Cargando conversación...</span>
      </div>
    )
  }

  if (status === 'notfound' || status === 'error') {
    const notFound = status === 'notfound'
    const notFoundText = isGroup
      ? 'Solo los miembros del grupo pueden ver su chat'
      : 'Esta conversación no existe o no tienes acceso a ella'
    return (
      <div className="flex flex-1 flex-col">
        {!isGroup && (
          <div className="flex h-14 items-center border-b border-line px-2 lg:hidden">
            <BackToList />
          </div>
        )}
        <div role={notFound ? undefined : 'alert'} className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <MessageCircleOff className="size-10 accent-solid" strokeWidth={1.7} aria-hidden="true" />
          <p className="font-semibold text-gray-900">{notFound ? notFoundText : 'No se pudo cargar la conversación'}</p>
          {!notFound && <p className="text-sm text-gray-500">{chat.error}</p>}
          {!notFound && (
            <button
              type="button"
              onClick={chat.retry}
              className="flex items-center gap-2 rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-white/[0.04]"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Reintentar
            </button>
          )}
        </div>
      </div>
    )
  }

  const other = conversation?.other_user ?? null // solo en el chat privado
  // Mi último mensaje: debajo va "Enviando...", "Enviado" o "Visto" ("Visto" solo existe en el chat privado)
  const lastMine = messages.findLast((m) => m.sender_id === user.id)

  const footerFor = (m) => {
    if (m.status === MESSAGE_STATUS.SENDING) return <span className="text-gray-400">Enviando...</span>
    if (m.status === MESSAGE_STATUS.FAILED) {
      return (
        <span className="text-red-600">
          No se envió ·{' '}
          <button type="button" onClick={() => chat.resend(m)} className="font-semibold underline hover:no-underline">
            Reintentar
          </button>
        </span>
      )
    }
    if (!isGroup && m === lastMine) return <span className="text-gray-500">{m.is_read ? 'Visto' : 'Enviado'}</span>
    return null
  }

  // En el chat privado siempre se puede escribir mientras se cumpla la regla; en el de grupo, siempre (si dejas
  // de ser miembro, la página del grupo te saca)
  const canWrite = isGroup || conversation.can_message

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {other && (
        <header className="flex h-16 shrink-0 items-center gap-2 border-b border-line px-2 sm:px-4">
          <BackToList />
          <Link to={profilePath(other.username)} className="flex min-w-0 items-center gap-3 rounded-lg p-1 hover:bg-white/[0.04]">
            <Avatar name={other.full_name || other.username} src={other.avatar_url} />
            <div className="min-w-0">
              <UserName user={other} link={false} className="max-w-full" />
              <p className="truncate text-xs text-gray-500">{other.role}</p>
            </div>
          </Link>
        </header>
      )}
      {!isGroup && conversation.marketplace_post && <ProductBar product={conversation.marketplace_post} />}

      <div className="relative min-h-0 flex-1">
        <div ref={scrollRef} onScroll={handleScroll} className="h-full overflow-y-auto px-3 py-4 sm:px-4">
          {loadingOlder && (
            <p className="flex items-center justify-center gap-2 pb-3 text-xs text-gray-500">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Cargando mensajes anteriores...
            </p>
          )}
          {olderError && (
            <p className="pb-3 text-center text-xs text-red-600">
              No se pudieron cargar los mensajes anteriores ·{' '}
              <button type="button" onClick={loadOlder} className="font-semibold underline">
                Reintentar
              </button>
            </p>
          )}
          {!hasOlder && messages.length > 0 && (
            <p className="pb-3 text-center text-xs text-gray-400">
              {isGroup ? 'Inicio del chat del grupo' : `Inicio de la conversación con ${displayName(other)}`}
            </p>
          )}
          {messages.length === 0 &&
            (isGroup ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <MessagesSquare className="size-10 accent-solid" strokeWidth={1.7} aria-hidden="true" />
                <p className="mt-3 font-semibold text-gray-900">Aún no hay mensajes</p>
                <p className="mt-1 text-sm text-gray-500">Escribe el primer mensaje del grupo.</p>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <Avatar name={other.full_name || other.username} src={other.avatar_url} size="lg" />
                <UserName user={other} layout="stacked" link={false} size="md" className="mt-3 items-center" />
                <p className="mt-1 text-sm text-gray-500">
                  {conversation.can_message ? `Envíale el primer mensaje a ${displayName(other)}.` : 'Aún no hay mensajes.'}
                </p>
              </div>
            ))}

          <div className="-mt-3">
            {messages.map((m, index) => {
              const previous = messages[index - 1]
              const newDay = index === 0 || !isSameDay(previous.created_at, m.created_at)
              const isMine = m.sender_id === user.id
              // Un mensaje con aviso debajo ("Enviado", "Reintentar") cierra su racha para que el aviso no quede
              // entre dos burbujas pegadas
              const footer = footerFor(m)
              const isFirst = newDay || !sameRun(previous, m) || Boolean(footerFor(previous))
              const isLast = Boolean(footer) || !sameRun(m, messages[index + 1])
              return (
                <Fragment key={m.client_id ?? m.id}>
                  {newDay && (
                    <p className="pt-5 pb-2 text-center">
                      <span className="rounded-full border border-line bg-white/[0.04] px-3 py-1 text-xs font-medium text-gray-600">
                        {formatDayLabel(m.created_at)}
                      </span>
                    </p>
                  )}
                  <MessageBubble
                    message={m}
                    isMine={isMine}
                    footer={footer}
                    isFirst={isFirst}
                    isLast={isLast}
                    // Grupo: nombre (primero de la racha) y avatar (último) en los mensajes ajenos
                    sender={isGroup && !isMine ? m.sender : undefined}
                    // Solo los mensajes de otros ya guardados (con id) se pueden reportar
                    onReport={!isMine && m.id ? () => setReportingId(m.id) : undefined}
                  />
                </Fragment>
              )
            })}
          </div>
        </div>

        {showNewButton && (
          <button
            type="button"
            onClick={scrollToBottom}
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white shadow-[var(--shadow-float)] hover:brightness-110"
          >
            Nuevos mensajes
            <ArrowDown className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Fuera del área con scroll para que aparecer/desaparecer no mueva los mensajes (solo chat privado) */}
      {!isGroup && (
        <p aria-live="polite" className="h-5 shrink-0 px-4 text-xs text-gray-500 italic">
          {chat.typing ? `${displayName(other)} está escribiendo...` : ''}
        </p>
      )}

      {canWrite ? (
        <MessageInput onSend={chat.send} onTyping={chat.emitTyping} initialValue={draft} />
      ) : (
        <p className="flex items-center justify-center gap-2 border-t border-line bg-gray-50 p-4 text-center text-sm text-gray-600">
          <Ban className="size-4 shrink-0" aria-hidden="true" />
          Ya no puedes enviar mensajes a este usuario
        </p>
      )}

      <ReportDialog
        open={reportingId !== null}
        targetType={isGroup ? REPORT_TARGETS.GROUP_MESSAGE : REPORT_TARGETS.MESSAGE}
        targetId={reportingId}
        onClose={() => setReportingId(null)}
      />
    </div>
  )
}

export default ChatWindow
