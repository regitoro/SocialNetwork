import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as notificationsApi from '../api/notifications.js'
import { NOTIFICATION_EVENTS } from '../constants/notifications.js'
import { useCursorList } from '../hooks/useCursorList.js'
import { useSocket } from './SocketContext.jsx'

const NotificationsContext = createContext(null)

// Estado ÚNICO de las notificaciones: lo comparten la campana, la página /notificaciones, el aviso flotante
// y el título de la pestaña. Se monta en MainLayout (solo existe con sesión).
// - La lista se pide por páginas a la API (useCursorList) y se mantiene al día con los eventos del socket.
// - unreadCount viene del servidor (cada evento trae el número real), salvo en los avisos masivos
//   (ej. una noticia de prioridad alta): ahí unread_count llega en null y el número se ajusta aquí.
export function NotificationsProvider({ children }) {
  const socket = useSocket()
  const list = useCursorList(notificationsApi.getNotifications, 'notifications')
  const { setItems, refresh } = list
  const [unreadCount, setUnreadCount] = useState(0)
  const [incoming, setIncoming] = useState(null) // la última que llegó por socket (para el aviso flotante)

  // Si falla se deja el valor que había: el contador no es crítico y el próximo evento lo corrige
  const refreshCount = useCallback(() => notificationsApi.getUnreadCount().then(setUnreadCount, () => {}), [])

  useEffect(() => {
    refreshCount()
  }, [refreshCount])

  // --- Eventos en tiempo real ---
  useEffect(() => {
    if (!socket) return

    const handleNew = ({ notification, unread_count }) => {
      setItems((prev) => (prev.some((n) => n.id === notification.id) ? prev : [notification, ...prev]))
      // null = aviso masivo: el servidor no cuenta por usuario, así que se suma 1 aquí
      setUnreadCount((count) => (unread_count === null ? count + 1 : unread_count))
      setIncoming(notification)
    }
    // Se deshizo la acción (quitó el like, canceló la solicitud, se borró la noticia...): desaparece de la lista
    // y del aviso. null = borrado masivo: se restan las que no estaban leídas (unread_removed).
    const handleRemoved = ({ ids, unread_count, unread_removed = 0 }) => {
      setItems((prev) => prev.filter((n) => !ids.includes(n.id)))
      setUnreadCount((count) => (unread_count === null ? Math.max(count - unread_removed, 0) : unread_count))
      setIncoming((current) => (current && ids.includes(current.id) ? null : current))
    }
    // Se marcaron como leídas en otra pestaña
    const handleCount = ({ unread_count }) => {
      setUnreadCount(unread_count)
      if (unread_count === 0) setItems((prev) => prev.map((n) => (n.is_read ? n : { ...n, is_read: true })))
    }
    // Al recuperar la conexión (wifi, servidor reiniciado...) se piden de nuevo, por si llegó algo mientras tanto
    const handleReconnect = () => {
      refresh()
      refreshCount()
    }

    socket.on(NOTIFICATION_EVENTS.NEW, handleNew)
    socket.on(NOTIFICATION_EVENTS.REMOVED, handleRemoved)
    socket.on(NOTIFICATION_EVENTS.COUNT, handleCount)
    socket.io.on('reconnect', handleReconnect)
    return () => {
      socket.off(NOTIFICATION_EVENTS.NEW, handleNew)
      socket.off(NOTIFICATION_EVENTS.REMOVED, handleRemoved)
      socket.off(NOTIFICATION_EVENTS.COUNT, handleCount)
      socket.io.off('reconnect', handleReconnect)
    }
  }, [socket, setItems, refresh, refreshCount])

  // --- Acciones (optimistas: se pinta el cambio al instante y el servidor confirma el número real) ---

  // Recibe la notificación completa: si ya estaba leída no hace nada
  const markAsRead = useCallback(
    async (notification) => {
      if (notification.is_read) return
      setItems((prev) => prev.map((n) => (n.id === notification.id ? { ...n, is_read: true } : n)))
      setUnreadCount((count) => Math.max(count - 1, 0))
      try {
        setUnreadCount(await notificationsApi.markAsRead(notification.id))
      } catch {
        refreshCount()
      }
    },
    [setItems, refreshCount],
  )

  const markAllAsRead = useCallback(async () => {
    setItems((prev) => prev.map((n) => (n.is_read ? n : { ...n, is_read: true })))
    setUnreadCount(0)
    try {
      setUnreadCount(await notificationsApi.markAllAsRead())
    } catch {
      refreshCount()
    }
  }, [setItems, refreshCount])

  const dismissIncoming = useCallback(() => setIncoming(null), [])

  const value = useMemo(
    () => ({
      notifications: list.items,
      unreadCount,
      loading: list.loading,
      error: list.error,
      hasMore: list.hasMore,
      isEmpty: list.isEmpty,
      loadMore: list.loadMore, // también sirve para "Reintentar"
      markAsRead,
      markAllAsRead,
      incoming,
      dismissIncoming,
    }),
    [list.items, list.loading, list.error, list.hasMore, list.isEmpty, list.loadMore, unreadCount, markAsRead, markAllAsRead, incoming, dismissIncoming],
  )

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}

// const { notifications, unreadCount, markAsRead, ... } = useNotifications()
// oxlint-disable-next-line react/only-export-components
export function useNotifications() {
  const context = useContext(NotificationsContext)
  if (!context) {
    throw new Error('useNotifications debe usarse dentro de <NotificationsProvider>')
  }
  return context
}

// Solo el contador, y 0 fuera del Provider (ej. en /login). Lo usa usePageTitle, que también corre sin sesión.
// oxlint-disable-next-line react/only-export-components
export function useUnreadNotificationsCount() {
  return useContext(NotificationsContext)?.unreadCount ?? 0
}
