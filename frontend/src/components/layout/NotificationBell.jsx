import { Bell } from 'lucide-react'

// Campana de notificaciones. Por ahora solo es visual (count = 0).
// Más adelante se le pasará el contador real que llegue por Socket.IO: <NotificationBell count={n} />
function NotificationBell({ count = 0 }) {
  const label = count > 0 ? `Notificaciones (${count} sin leer)` : 'Notificaciones'

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="relative rounded-full p-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900"
    >
      <Bell className="size-5" aria-hidden="true" />
      {/* El globo rojo solo aparece cuando hay notificaciones sin leer */}
      {count > 0 && (
        <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] leading-none font-bold text-white">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </button>
  )
}

export default NotificationBell
