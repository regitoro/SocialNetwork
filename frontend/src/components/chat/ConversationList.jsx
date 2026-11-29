import { useEffect, useRef } from 'react'
import { NavLink } from 'react-router-dom'
import { MessageCircle, RefreshCw, Tag } from 'lucide-react'
import * as chatApi from '../../api/chat.js'
import { CHAT_EVENTS, chatPath } from '../../constants/chat.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useChat } from '../../context/ChatContext.jsx'
import { useSocket } from '../../context/SocketContext.jsx'
import { useCursorList } from '../../hooks/useCursorList.js'
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js'
import { useInfiniteScroll } from '../../hooks/useInfiniteScroll.js'
import { formatDateTime, timeAgo } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'
import CountBadge from '../ui/CountBadge.jsx'
import UserName from '../ui/UserName.jsx'

// La más reciente arriba (mismo orden que el backend)
const byNewest = (a, b) => new Date(b.updated_at) - new Date(a.updated_at) || b.id - a.id

// Bandeja de conversaciones con scroll infinito. Se reordena sola cuando llega un mensaje.
// activeId: la conversación abierta (se resalta y no muestra no leídos: la ventana ya los está leyendo).
function ConversationList({ activeId }) {
  const { user } = useAuth()
  const socket = useSocket()
  const { rememberConversation } = useChat()
  const list = useCursorList(chatApi.getConversations, 'conversations')
  const { setItems } = list

  const sentinelRef = useInfiniteScroll(list.loadMore, { enabled: list.hasMore && !list.loading && !list.error })
  const showSkeleton = useDelayedFlag(list.loading, 250)

  // Valores actuales para los manejadores del socket (sin volver a suscribirse en cada cambio)
  const itemsRef = useRef(list.items)
  const activeIdRef = useRef(activeId)
  useEffect(() => {
    itemsRef.current = list.items
    activeIdRef.current = activeId
  })

  // Cada conversación cargada se guarda en ChatContext (para el aviso flotante, sin pedirla otra vez)
  useEffect(() => {
    list.items.forEach(rememberConversation)
  }, [list.items, rememberConversation])

  useEffect(() => {
    if (!socket) return

    // Mensaje nuevo: la conversación sube con su último mensaje. Si no estaba cargada (es nueva o estaba en
    // otra página) se pide completa a la API, que ya la trae con el mensaje y los no leídos.
    const handleMessage = ({ message, conversation_id: conversationId }) => {
      if (!itemsRef.current.some((c) => c.id === conversationId)) {
        chatApi.getConversation(conversationId).then(
          (conversation) =>
            setItems((prev) => (prev.some((c) => c.id === conversation.id) ? prev : [conversation, ...prev].sort(byNewest))),
          () => {},
        )
        return
      }
      const fromOther = message.sender_id !== user.id
      setItems((prev) =>
        prev
          .map((c) =>
            c.id !== conversationId
              ? c
              : {
                  ...c,
                  last_message: { content: message.content, sender_id: message.sender_id, created_at: message.created_at },
                  updated_at: message.created_at,
                  // En la conversación abierta no se suman: la ventana los marca como leídos
                  unread_count: fromOther && conversationId !== activeIdRef.current ? c.unread_count + 1 : c.unread_count,
                },
          )
          .sort(byNewest),
      )
    }

    // El contador cambió (la ventana marcó como leída la conversación abierta, o se leyó en otra pestaña)
    const handleCount = ({ unread_count }) => {
      setItems((prev) =>
        prev.map((c) =>
          (unread_count === 0 || c.id === activeIdRef.current) && c.unread_count > 0 ? { ...c, unread_count: 0 } : c,
        ),
      )
    }

    // Un administrador borró un mensaje. El evento no dice si era el último, así que se vuelve a pedir la
    // conversación (trae el último mensaje real y los no leídos). Si ya no le quedan mensajes, se muestra
    // "Mensaje eliminado" en lugar de quitarla de la bandeja.
    const handleDeleted = ({ conversation_id: conversationId }) => {
      if (!itemsRef.current.some((c) => c.id === conversationId)) return
      chatApi.getConversation(conversationId).then(
        (fresh) =>
          setItems((prev) =>
            prev.map((c) => (c.id === conversationId ? { ...fresh, last_message_deleted: !fresh.last_message } : c)),
          ),
        () => {},
      )
    }

    socket.on(CHAT_EVENTS.MESSAGE_NEW, handleMessage)
    socket.on(CHAT_EVENTS.UNREAD_COUNT, handleCount)
    socket.on(CHAT_EVENTS.MESSAGE_DELETED, handleDeleted)
    return () => {
      socket.off(CHAT_EVENTS.MESSAGE_NEW, handleMessage)
      socket.off(CHAT_EVENTS.UNREAD_COUNT, handleCount)
      socket.off(CHAT_EVENTS.MESSAGE_DELETED, handleDeleted)
    }
  }, [socket, user.id, setItems])

  if (list.isEmpty) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <MessageCircle className="size-10 accent-solid" strokeWidth={1.7} aria-hidden="true" />
        <p className="mt-3 font-semibold text-gray-900">Aún no tienes conversaciones</p>
        <p className="mt-1 text-sm text-gray-500">
          Entra al perfil de un amigo y toca "Enviar mensaje" para empezar.
        </p>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <ul className="py-1.5">
        {list.items.map((conversation) => (
          <ConversationItem
            key={conversation.id}
            conversation={conversation}
            isMine={conversation.last_message?.sender_id === user.id}
            unreadCount={conversation.id === activeId ? 0 : conversation.unread_count}
          />
        ))}
        {showSkeleton &&
          Array.from({ length: list.items.length === 0 ? 5 : 1 }, (_, index) => <ConversationSkeleton key={index} />)}
      </ul>

      {list.error && (
        <div role="alert" className="m-3 flex flex-col items-center gap-2 rounded-[var(--radius-card)] border border-red-500/25 p-4 text-center">
          <p className="text-sm text-red-700">No se pudieron cargar las conversaciones. {list.error}</p>
          <button
            type="button"
            onClick={list.loadMore}
            className="flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] bg-white/[0.06] px-3 text-[13px] font-semibold text-gray-900 hover:bg-white/[0.1]"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      <div ref={sentinelRef} aria-hidden="true" />
    </div>
  )
}

function ConversationItem({ conversation, isMine, unreadCount }) {
  const { other_user: other, last_message: last } = conversation
  const unread = unreadCount > 0

  return (
    <li>
      <NavLink
        to={chatPath(conversation.id)}
        // Activa: fondo un poco más claro y una barra rosa (el acento de Mensajes) a la izquierda
        className={({ isActive }) =>
          `relative mx-2 my-0.5 flex items-center gap-3 rounded-[12px] px-3 py-2.5 transition-colors duration-150 ${
            isActive
              ? 'bg-white/[0.06] before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-r-full before:bg-(--accent)'
              : 'hover:bg-white/[0.04]'
          }`
        }
      >
        <Avatar name={other.full_name || other.username} src={other.avatar_url} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className={`flex min-w-0 items-center gap-1 text-sm ${unread ? 'font-bold text-gray-900' : 'font-semibold text-gray-900'}`}>
              <UserName user={other} link={false} nameClassName={unread ? 'font-bold' : ''} />
              {/* Conversación sobre un producto del Marketplace */}
              {conversation.marketplace_post && (
                <span title={`Sobre: ${conversation.marketplace_post.title}`} className="shrink-0">
                  <Tag className="size-3.5 text-gray-400" aria-hidden="true" />
                  <span className="sr-only">(sobre un producto del Marketplace)</span>
                </span>
              )}
            </p>
            {last && (
              <time
                dateTime={last.created_at}
                title={formatDateTime(last.created_at)}
                className={`shrink-0 text-xs ${unread ? 'font-semibold text-link' : 'text-gray-500'}`}
              >
                {timeAgo(last.created_at)}
              </time>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className={`truncate text-sm ${unread ? 'font-medium text-gray-900' : 'text-gray-500'}`}>
              {last
                ? `${isMine ? 'Tú: ' : ''}${last.content}`
                : conversation.last_message_deleted
                  ? <span className="italic">Mensaje eliminado</span>
                  : 'Sin mensajes'}
            </p>
            <CountBadge count={unreadCount} label={`${unreadCount} sin leer`} />
          </div>
        </div>
      </NavLink>
    </li>
  )
}

function ConversationSkeleton() {
  return (
    <li aria-hidden="true" className="flex animate-pulse items-center gap-3 px-4 py-3">
      <div className="size-10 rounded-full bg-gray-200" />
      <div className="flex-1 space-y-2">
        <div className="h-3 w-28 rounded bg-gray-200" />
        <div className="h-2.5 w-40 rounded bg-gray-200" />
      </div>
    </li>
  )
}

export default ConversationList
