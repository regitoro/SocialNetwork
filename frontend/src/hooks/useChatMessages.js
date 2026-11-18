import { useCallback, useEffect, useRef, useState } from 'react'
import * as chatApi from '../api/chat.js'
import { getErrorMessage } from '../api/axios.js'
import { CHAT_EVENTS, MESSAGE_STATUS, TYPING_TIMEOUT_MS } from '../constants/chat.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useSocket } from '../context/SocketContext.jsx'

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

// Todo el estado de UNA conversación abierta: datos, mensajes (del más viejo al más nuevo), mensajes
// anteriores, eventos en tiempo real, envío optimista, "escribiendo..." y marcar como leído.
// onBeforeChange(kind): se llama JUSTO ANTES de cambiar la lista, para que la ventana decida el scroll:
//   'initial' (primera carga), 'older' (se agregan arriba), 'mine' (mensaje mío) o 'incoming' (del otro).
export function useChatMessages(conversationId, { onBeforeChange } = {}) {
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
    // 400 (id inválido) y 404 (no existe o no participas) → "no encontrada"
    setStatus([400, 404].includes(err.response?.status) ? 'notfound' : 'error')
    setError(getErrorMessage(err))
  }, [])
  const load = useCallback(
    () => Promise.all([chatApi.getConversation(conversationId), chatApi.getMessages(conversationId)]),
    [conversationId],
  )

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
    chatApi
      .getMessages(conversationId, { cursor: nextCursor })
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
  }, [conversationId, nextCursor])

  // --- Tiempo real ---

  useEffect(() => {
    if (!socket) return

    const handleMessage = ({ message, conversation_id: id, client_id: clientId }) => {
      if (id !== conversationId) return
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
      if (id !== conversationId || readerId === user.id) return
      setMessages((prev) => prev.map((m) => (m.sender_id === user.id && m.id && !m.is_read ? { ...m, is_read: true } : m)))
    }

    // "escribiendo...": se oculta sola si no llega otro aviso en TYPING_TIMEOUT_MS
    const handleTyping = ({ conversation_id: id, user_id: typingUserId }) => {
      if (id !== conversationId || typingUserId === user.id) return
      setTyping(true)
      clearTimeout(typingTimerRef.current)
      typingTimerRef.current = setTimeout(() => setTyping(false), TYPING_TIMEOUT_MS)
    }

    // Un administrador borró un mensaje (desde un reporte): desaparece de la conversación
    const handleDeleted = ({ conversation_id: id, message_id: messageId }) => {
      if (id !== conversationId) return
      setMessages((prev) => prev.filter((m) => m.id !== messageId))
    }

    socket.on(CHAT_EVENTS.MESSAGE_NEW, handleMessage)
    socket.on(CHAT_EVENTS.MESSAGE_READ, handleRead)
    socket.on(CHAT_EVENTS.TYPING, handleTyping)
    socket.on(CHAT_EVENTS.MESSAGE_DELETED, handleDeleted)
    return () => {
      socket.off(CHAT_EVENTS.MESSAGE_NEW, handleMessage)
      socket.off(CHAT_EVENTS.MESSAGE_READ, handleRead)
      socket.off(CHAT_EVENTS.TYPING, handleTyping)
      socket.off(CHAT_EVENTS.MESSAGE_DELETED, handleDeleted)
    }
  }, [socket, conversationId, user.id])

  useEffect(() => () => clearTimeout(typingTimerRef.current), [])

  // Avisa "escribiendo..." al otro (MessageInput ya lo limita a una vez cada 2 s)
  const emitTyping = useCallback(() => {
    socket?.emit(CHAT_EVENTS.TYPING, { conversation_id: conversationId })
  }, [socket, conversationId])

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
      chatApi.markAsRead(conversationId).catch(() => {
        markedUpToRef.current = previous // se reintentará con el siguiente mensaje o al volver a la pestaña
      })
    }
    mark()
    document.addEventListener('visibilitychange', mark)
    return () => document.removeEventListener('visibilitychange', mark)
  }, [status, lastFromOtherId, conversationId])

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
                conversation_id: conversationId,
                sender_id: user.id,
                content,
                is_read: false,
                created_at: new Date().toISOString(),
                status: MESSAGE_STATUS.SENDING,
              },
            ],
      )
      try {
        const { message } = await chatApi.sendMessage(conversationId, content, clientId)
        setMessages((prev) => upsertMessage(prev, message, clientId))
      } catch (err) {
        setMessages((prev) =>
          prev.map((m) => (m.client_id === clientId && m.id === null ? { ...m, status: MESSAGE_STATUS.FAILED } : m)),
        )
        // Ya no se cumple la regla (dejaron de ser amigos, cuenta suspendida...): se cambia la caja por el aviso
        if (err.response?.status === 403) setConversation((prev) => prev && { ...prev, can_message: false })
      }
    },
    [conversationId, user.id],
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
    emitTyping,
    send,
    resend,
  }
}
