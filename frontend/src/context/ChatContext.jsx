import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import * as chatApi from '../api/chat.js'
import { CHAT_EVENTS } from '../constants/chat.js'
import { useAuth } from './AuthContext.jsx'
import { useSocket } from './SocketContext.jsx'

const ChatContext = createContext(null)

// Estado global del chat. Se monta en MainLayout (solo existe con sesión).
// - unreadCount: conversaciones con mensajes sin leer (opción "Mensajes" del menú). Se carga al entrar y se
//   actualiza con chat:unread-count.
// - incoming: el último mensaje que llegó de una conversación que NO estás viendo (aviso flotante, ChatToast).
// - La ventana del chat avisa qué conversación está abierta con setActiveConversationId.
export function ChatProvider({ children }) {
  const { user } = useAuth()
  const socket = useSocket()
  const [unreadCount, setUnreadCount] = useState(0)
  const [incoming, setIncoming] = useState(null)

  // En refs (y no en estado) porque solo se consultan al llegar un mensaje: cambiarlos no debe re-renderizar
  const activeConversationRef = useRef(null)
  const otherUsers = useRef(new Map()) // conversation_id → other_user (para el aviso, sin pedirlo cada vez)

  const refreshCount = useCallback(() => chatApi.getUnreadCount().then(setUnreadCount, () => {}), [])

  useEffect(() => {
    refreshCount()
  }, [refreshCount])

  // La bandeja y la ventana guardan aquí el otro usuario de cada conversación que cargan
  const rememberConversation = useCallback((conversation) => {
    otherUsers.current.set(conversation.id, conversation.other_user)
  }, [])

  // id de la conversación abierta, o null
  const setActiveConversationId = useCallback((id) => {
    activeConversationRef.current = id
  }, [])

  // Busca al otro usuario de la conversación (de memoria o, si no se conoce, en la API)
  const findOtherUser = useCallback(async (conversationId) => {
    if (!otherUsers.current.has(conversationId)) {
      rememberConversation(await chatApi.getConversation(conversationId))
    }
    return otherUsers.current.get(conversationId)
  }, [rememberConversation])

  useEffect(() => {
    if (!socket) return

    const handleCount = ({ unread_count }) => setUnreadCount(unread_count)

    const handleMessage = async ({ message, conversation_id: conversationId }) => {
      if (message.sender_id === user.id) return // los míos (de otra pestaña) no avisan
      const viewing = activeConversationRef.current === conversationId && document.visibilityState === 'visible'
      if (viewing) return
      try {
        const otherUser = await findOtherUser(conversationId)
        setIncoming({ conversationId, message, otherUser })
      } catch {
        // Si no se pudo saber de quién es, no se muestra el aviso (el contador del menú sí cambia)
      }
    }

    socket.on(CHAT_EVENTS.UNREAD_COUNT, handleCount)
    socket.on(CHAT_EVENTS.MESSAGE_NEW, handleMessage)
    socket.io.on('reconnect', refreshCount) // por si llegaron mensajes mientras no había conexión
    return () => {
      socket.off(CHAT_EVENTS.UNREAD_COUNT, handleCount)
      socket.off(CHAT_EVENTS.MESSAGE_NEW, handleMessage)
      socket.io.off('reconnect', refreshCount)
    }
  }, [socket, user.id, findOtherUser, refreshCount])

  const dismissIncoming = useCallback(() => setIncoming(null), [])

  const value = useMemo(
    () => ({ unreadCount, incoming, dismissIncoming, setActiveConversationId, rememberConversation }),
    [unreadCount, incoming, dismissIncoming, setActiveConversationId, rememberConversation],
  )

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
}

// const { unreadCount, setActiveConversationId, ... } = useChat()
// oxlint-disable-next-line react/only-export-components
export function useChat() {
  const context = useContext(ChatContext)
  if (!context) {
    throw new Error('useChat debe usarse dentro de <ChatProvider>')
  }
  return context
}
