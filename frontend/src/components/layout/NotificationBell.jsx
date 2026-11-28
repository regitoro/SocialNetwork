import { useCallback, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, BellOff, CheckCheck } from 'lucide-react'
import { useNotifications } from '../../context/NotificationsContext.jsx'
import { useClickOutside } from '../../hooks/useClickOutside.js'
import { BELL_PREVIEW_SIZE, NOTIFICATIONS_PATH } from '../../constants/notifications.js'
import NotificationItem from '../notifications/NotificationItem.jsx'

// Campana del Navbar: número de no leídas y, al abrirla, las últimas notificaciones.
// Se cierra al elegir una, al hacer clic fuera o con Esc.
function NotificationBell() {
  const { notifications, unreadCount, loading, error, markAsRead, markAllAsRead } = useNotifications()
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  const close = useCallback(() => setOpen(false), [])
  useClickOutside(containerRef, close, open)

  const recent = notifications.slice(0, BELL_PREVIEW_SIZE)
  const label = unreadCount > 0 ? `Notificaciones (${unreadCount} sin leer)` : 'Notificaciones'

  // Al elegir una: se marca como leída y se cierra el menú (el Link navega a su enlace)
  const handleSelect = (notification) => {
    markAsRead(notification)
    close()
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={label}
        title={label}
        aria-haspopup="true"
        aria-expanded={open}
        className={`relative rounded-full p-2 transition-colors hover:bg-white/[0.06] hover:text-gray-900 ${open ? 'bg-white/[0.08] text-gray-900' : 'text-gray-600'}`}
      >
        <Bell className="size-5" aria-hidden="true" />
        {/* El globo azul solo aparece cuando hay notificaciones sin leer (borde del color de la barra para separarlo) */}
        {unreadCount > 0 && (
          <span className="absolute top-0 right-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-[#111318] bg-primary px-1 text-[10px] leading-none font-bold text-white tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        // En celular ocupa casi todo el ancho debajo del Navbar; desde sm, un panel bajo la campana
        <div className="fixed inset-x-2 top-16 z-40 overflow-hidden rounded-[var(--radius-card)] border border-line-strong bg-elevated shadow-[var(--shadow-float)] motion-safe:animate-modal-in sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="font-semibold tracking-title text-gray-900">Notificaciones</h2>
            <button
              type="button"
              onClick={markAllAsRead}
              disabled={unreadCount === 0}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-link hover:bg-white/[0.05] disabled:cursor-default disabled:text-gray-400 disabled:hover:bg-transparent"
            >
              <CheckCheck className="size-4" aria-hidden="true" />
              Marcar todas como leídas
            </button>
          </div>

          <div className="max-h-[min(28rem,calc(100vh-10rem))] overflow-y-auto">
            {recent.length > 0 ? (
              <ul className="divide-y divide-gray-100">
                {recent.map((notification) => (
                  <NotificationItem key={notification.id} notification={notification} onSelect={handleSelect} />
                ))}
              </ul>
            ) : (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <BellOff className="size-8 text-gray-400" aria-hidden="true" />
                <p className="mt-2 text-sm text-gray-500">
                  {loading ? 'Cargando...' : error ? `No se pudieron cargar. ${error}` : 'No tienes notificaciones'}
                </p>
              </div>
            )}
          </div>

          <Link
            to={NOTIFICATIONS_PATH}
            onClick={close}
            className="block border-t border-line px-4 py-3 text-center text-sm font-semibold text-link hover:bg-white/[0.04]"
          >
            Ver todas
          </Link>
        </div>
      )}
    </div>
  )
}

export default NotificationBell
