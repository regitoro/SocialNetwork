import { useCallback, useEffect, useRef, useState } from 'react'
import * as chatApi from '../api/chat.js'
import * as groupsApi from '../api/groups.js'
import { getErrorMessage } from '../api/axios.js'
import { CHAT_EVENTS, CHAT_KINDS, MESSAGE_STATUS, TYPING_TIMEOUT_MS } from '../constants/chat.js'
import { GROUP_EVENTS } from '../constants/groups.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useSocket } from '../context/SocketContext.jsx'

// Lo que cambia entre el chat privado y el de grupo. El resto (lista, mensajes anteriores, envío optimista con
// client_id, marcar como leído) es igual para los dos.
// - load(id) → [datos del chat (la conversación, o null en un grupo: la página ya lo cargó), primera página]
// - idField: campo de los eventos que dice a qué chat pertenecen
// - events: qué eventos de Socket.IO escucha (READ y TYPING solo existen en el privado)
const SOURCES = {
  [CHAT_KINDS.PRIVATE]: {
    load: (id) => Promise.all([chatApi.getConversation(id), chatApi.getMessages(id)]),
    getMessages: chatApi.getMessages,
    send: chatApi.sendMessage,
    markAsRead: chatApi.markAsRead,
    idField: 'conversation_id',
    events: {
      NEW: CHAT_EVENTS.MESSAGE_NEW,
      DELETED: CHAT_EVENTS.MESSAGE_DELETED,
      READ: CHAT_EVENTS.MESSAGE_READ,
      TYPING: CHAT_EVENTS.TYPING,
    },
  },
  [CHAT_KINDS.GROUP]: {
    load: (id) => groupsApi.getMessages(id).then((page) => [null, page]),
    getMessages: groupsApi.getMessages,
    send: groupsApi.sendMessage,
    markAsRead: groupsApi.markAsRead,
    idField: 'group_id',
    events: { NEW: GROUP_EVENTS.MESSAGE_NEW, DELETED: GROUP_EVENTS.MESSAGE_DELETED },
  },
}

// Pone el mensaje real (de la API o de message:new) en la lista SIN duplicarlo:
// - si ya está (por id), solo se quita el optimista que quedara con ese clientId;
// - si hay un optimista con ese clientId, se reemplaza en su mismo lugar;
// - si no, se agrega al final (un mensaje del otro, o mío desde otra pestaña).
function upsertMessage(prev, message, clientId) {
  const pendingIndex = clientId ? prev.findIndex((m) => m.client_id === clientId && m.id === null) : -1
  if (prev.some((m) => m.id === message.id)) {
    return pendingIndex >= 0 ? prev.filter((_, index) => index !== pendingIndex) : prev
  }
  // client_id se conserva para que la key de React no cambie (la burbuja no se vuelve a montar)
  const real = { ...message, client_id: clientId ?? undefined }
  if (pendingIndex < 0) return [...prev, real]
  const next = [...prev]
  next[pendingIndex] = real
  return next
}

// Todo el estado de UN chat abierto (una conversación privada o el chat de un grupo): datos, mensajes (del más
// viejo al más nuevo), mensajes anteriores, eventos en tiempo real, envío optimista, "escribiendo..." (solo
// privado) y marcar como leído.
// kind: CHAT_KINDS.PRIVATE | CHAT_KINDS.GROUP. chatId: id de la conversación o del grupo.
// onBeforeChange(change): se llama JUSTO ANTES de cambiar la lista, para que la ventana decida el scroll:
//   'initial' (primera carga), 'older' (se agregan arriba), 'mine' (mensaje mío) o 'incoming' (de otro).
export function useChatMessages(kind, chatId, { onBeforeChange } = {}) {
  const source = SOURCES[kind]
  const { user } = useAuth()
  const socket = useSocket()
  const [conversation, setConversation] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | notfound | error
  const [error, setError] = useState('')
  const [messages, setMessages] = useState([])
  const [nextCursor, setNextCursor] = useState(null)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [olderError, setOlderError] = useState('')
  const [typing, setTyping] = useState(false)

  const loadingOlderRef = useRef(false)
  const typingTimerRef = useRef(null)
  const markedUpToRef = useRef(0) // id del último mensaje del otro que ya se marcó como leído
  const onBeforeChangeRef = useRef(onBeforeChange)
  useEffect(() => {
    onBeforeChangeRef.current = onBeforeChange
  })

  // --- Primera carga: la conversación y la última página de mensajes ---

  const applyLoaded = useCallback(([data, page]) => {
    onBeforeChangeRef.current?.('initial')
    setConversation(data)
    setMessages([...page.messages].reverse()) // la API los manda del más nuevo al más viejo
    setNextCursor(page.nextCursor)
    setStatus('ready')
  }, [])
  const applyError = useCallback((err) => {
    // 400 (id inválido) y 404 (no existe, no participas o no eres miembro) → "no encontrada"
    setStatus([400, 404].includes(err.response?.status) ? 'notfound' : 'error')
    setError(getErrorMessage(err))
  }, [])
  const load = useCallback(() => source.load(chatId), [source, chatId])

  useEffect(() => {
    let cancelled = false
    load().then(
      (result) => !cancelled && applyLoaded(result),
      (err) => !cancelled && applyError(err),
    )
    return () => {
      cancelled = true
    }
  }, [load, applyLoaded, applyError])

  const retry = () => {
    setStatus('loading')
    load().then(applyLoaded, applyError)
  }

  // --- Mensajes anteriores (al subir hasta arriba) ---

  const loadOlder = useCallback(() => {
    if (loadingOlderRef.current || nextCursor === null) return
    loadingOlderRef.current = true
    setLoadingOlder(true)
    setOlderError('')
    source
      .getMessages(chatId, { cursor: nextCursor })
      .then(
        (page) => {
          onBeforeChangeRef.current?.('older')
          setMessages((prev) => {
            const known = new Set(prev.map((m) => m.id))
            return [...[...page.messages].reverse().filter((m) => !known.has(m.id)), ...prev]
          })
          setNextCursor(page.nextCursor)
        },
        (err) => setOlderError(getErrorMessage(err)),
      )
      .finally(() => {
        loadingOlderRef.current = false
        setLoadingOlder(false)
      })
  }, [source, chatId, nextCursor])

  // --- Tiempo real ---

  useEffect(() => {
    if (!socket) return

    const { idField, events } = source
    const handleMessage = ({ message, [idField]: id, client_id: clientId }) => {
      if (id !== chatId) return
      const mine = message.sender_id === user.id
      onBeforeChangeRef.current?.(mine ? 'mine' : 'incoming')
      setMessages((prev) => upsertMessage(prev, message, clientId))
      if (!mine) {
        clearTimeout(typingTimerRef.current)
        setTyping(false) // ya llegó lo que estaba escribiendo
      }
    }

    // El otro leyó mis mensajes → "Visto"
    const handleRead = ({ conversation_id: id, reader_id: readerId }) => {
      if (id !== chatId || readerId === user.id) return
      setMessages((prev) => prev.map((m) => (m.sender_id === user.id && m.id && !m.is_read ? { ...m, is_read: true } : m)))
    }

    // "escribiendo...": se oculta sola si no llega otro aviso en TYPING_TIMEOUT_MS
    const handleTyping = ({ conversation_id: id, user_id: typingUserId }) => {
      if (id !== chatId || typingUserId === user.id) return
      setTyping(true)
      clearTimeout(typingTimerRef.current)
      typingTimerRef.current = setTimeout(() => setTyping(false), TYPING_TIMEOUT_MS)
    }

    // Un administrador borró un mensaje (desde un reporte): desaparece de la conversación
    const handleDeleted = ({ [idField]: id, message_id: messageId }) => {
      if (id !== chatId) return
      setMessages((prev) => prev.filter((m) => m.id !== messageId))
    }

    // Solo los eventos que tiene este tipo de chat
    const handlers = [
      [events.NEW, handleMessage],
      [events.READ, handleRead],
      [events.TYPING, handleTyping],
      [events.DELETED, handleDeleted],
    ].filter(([event]) => event)
    handlers.forEach(([event, handler]) => socket.on(event, handler))
    return () => handlers.forEach(([event, handler]) => socket.off(event, handler))
  }, [socket, source, chatId, user.id])

  useEffect(() => () => clearTimeout(typingTimerRef.current), [])

  // Avisa "escribiendo..." al otro (MessageInput ya lo limita a una vez cada 2 s). Solo en el chat privado.
  const typingEvent = source.events.TYPING
  const emitTyping = useCallback(() => {
    socket?.emit(typingEvent, { conversation_id: chatId })
  }, [socket, typingEvent, chatId])

  // --- Marcar como leído mientras la conversación está abierta y visible ---
  // Se marca cuando hay un mensaje del otro más nuevo que el último marcado, y la pestaña está visible
  // (si está en segundo plano, se marca al volver a ella).
  let lastFromOtherId = 0
  for (const m of messages) {
    if (m.sender_id !== user.id && m.id > lastFromOtherId) lastFromOtherId = m.id
  }

  useEffect(() => {
    if (status !== 'ready') return
    const mark = () => {
      if (document.visibilityState !== 'visible') return
      // Al abrir se marca siempre (también corrige el contador del menú); después, solo si hay algo nuevo
      if (markedUpToRef.current !== 0 && lastFromOtherId <= markedUpToRef.current) return
      const previous = markedUpToRef.current
      markedUpToRef.current = Math.max(lastFromOtherId, 1)
      source.markAsRead(chatId).catch(() => {
        markedUpToRef.current = previous // se reintentará con el siguiente mensaje o al volver a la pestaña
      })
    }
    mark()
    document.addEventListener('visibilitychange', mark)
    return () => document.removeEventListener('visibilitychange', mark)
  }, [status, lastFromOtherId, source, chatId])

  // --- Envío optimista ---
  // El mensaje aparece al instante con un client_id temporal y status "sending". La respuesta de la API (o el
  // message:new con el mismo client_id, lo que llegue primero) lo reemplaza por el real sin duplicarlo.
  // clientId: solo al reintentar uno que falló.
  const send = useCallback(
    async (content, clientId = crypto.randomUUID()) => {
      onBeforeChangeRef.current?.('mine')
      setMessages((prev) =>
        prev.some((m) => m.client_id === clientId && m.id === null)
          ? prev.map((m) => (m.client_id === clientId ? { ...m, status: MESSAGE_STATUS.SENDING } : m))
          : [
              ...prev,
              {
                id: null,
                client_id: clientId,
                [source.idField]: chatId,
                sender_id: user.id,
                sender: { id: user.id, username: user.username, full_name: user.full_name, role: user.role, avatar_url: user.avatar_url },
                content,
                is_read: false,
                created_at: new Date().toISOString(),
                status: MESSAGE_STATUS.SENDING,
              },
            ],
      )
      try {
        const { message } = await source.send(chatId, content, clientId)
        setMessages((prev) => upsertMessage(prev, message, clientId))
      } catch (err) {
        setMessages((prev) =>
          prev.map((m) => (m.client_id === clientId && m.id === null ? { ...m, status: MESSAGE_STATUS.FAILED } : m)),
        )
        // Ya no se cumple la regla (dejaron de ser amigos, cuenta suspendida...): se cambia la caja por el aviso
        if (err.response?.status === 403) setConversation((prev) => prev && { ...prev, can_message: false })
      }
    },
    [source, chatId, user],
  )

  const resend = useCallback((message) => send(message.content, message.client_id), [send])

  return {
    conversation,
    status,
    error,
    retry,
    messages,
    hasOlder: nextCursor !== null,
    loadingOlder,
    olderError,
    loadOlder,
    typing,
    emitTyping: typingEvent ? emitTyping : undefined,
    send,
    resend,
  }
}
