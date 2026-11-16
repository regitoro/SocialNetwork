import { useEffect } from 'react'
import { APP_NAME } from '../constants/app.js'
import { useUnreadNotificationsCount } from '../context/NotificationsContext.jsx'

// Cambia el título de la pestaña: usePageTitle('Feed') → "Feed | Red Social Institucional".
// Con notificaciones sin leer lo antecede el número: "(3) Feed | Red Social Institucional"
// (fuera de la sesión, como en /login, el número siempre es 0).
// Al salir de la página se restaura el título anterior.
export function usePageTitle(title) {
  const unreadCount = useUnreadNotificationsCount()

  useEffect(() => {
    const previous = document.title
    const base = title ? `${title} | ${APP_NAME}` : APP_NAME
    document.title = unreadCount > 0 ? `(${unreadCount}) ${base}` : base
    return () => {
      document.title = previous
    }
  }, [title, unreadCount])
}
