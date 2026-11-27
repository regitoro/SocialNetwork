import { BellOff, CheckCheck, RefreshCw } from 'lucide-react'
import { useNotifications } from '../context/NotificationsContext.jsx'
import { useDelayedFlag } from '../hooks/useDelayedFlag.js'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll.js'
import PageHeader from '../components/PageHeader.jsx'
import NotificationItem from '../components/notifications/NotificationItem.jsx'

// Página /notificaciones: todas las notificaciones con scroll infinito.
// Usa el mismo estado que la campana (NotificationsContext): lo que se lee aquí también se ve leído allá.
function Notifications() {
  const { notifications, unreadCount, loading, error, hasMore, isEmpty, loadMore, markAsRead, markAllAsRead } =
    useNotifications()
  const sentinelRef = useInfiniteScroll(loadMore, { enabled: hasMore && !loading && !error })
  // Las filas de carga solo aparecen si la respuesta tarda (sin parpadeo)
  const showSkeleton = useDelayedFlag(loading, 250)

  return (
    <>
      <PageHeader title="Notificaciones" />

      <div className="mb-4 flex items-center justify-between gap-2">
        <p className="text-sm text-gray-600">
          {unreadCount > 0 ? `${unreadCount} sin leer` : 'Estás al día'}
        </p>
        <button
          type="button"
          onClick={markAllAsRead}
          disabled={unreadCount === 0}
          className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-link hover:bg-primary-light disabled:cursor-default disabled:text-gray-400 disabled:hover:bg-transparent"
        >
          <CheckCheck className="size-4" aria-hidden="true" />
          Marcar todas como leídas
        </button>
      </div>

      {isEmpty ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-surface px-6 py-12 text-center">
          <BellOff className="size-10 text-gray-400" aria-hidden="true" />
          <p className="mt-3 font-semibold text-gray-900">No tienes notificaciones</p>
          <p className="mt-1 text-sm text-gray-500">
            Aquí verás los likes, comentarios y solicitudes de amistad que recibas.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {(notifications.length > 0 || showSkeleton) && (
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-surface shadow-sm">
              {notifications.map((notification) => (
                <NotificationItem key={notification.id} notification={notification} onSelect={markAsRead} />
              ))}
              {showSkeleton &&
                Array.from({ length: notifications.length === 0 ? 4 : 1 }, (_, index) => (
                  <NotificationSkeleton key={index} />
                ))}
            </ul>
          )}

          {error && (
            <div
              role="alert"
              className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-6 text-center"
            >
              <p className="text-sm text-red-700">No se pudieron cargar las notificaciones. {error}</p>
              <button
                type="button"
                onClick={loadMore}
                className="flex items-center gap-2 rounded-lg bg-surface px-4 py-2 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-100"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                Reintentar
              </button>
            </div>
          )}

          {!hasMore && notifications.length > 0 && (
            <p className="py-4 text-center text-sm text-gray-400">No hay más notificaciones</p>
          )}

          {/* Centinela: cuando entra en pantalla se pide la siguiente página */}
          <div ref={sentinelRef} aria-hidden="true" />
        </div>
      )}
    </>
  )
}

function NotificationSkeleton() {
  return (
    <li aria-hidden="true" className="flex animate-pulse items-start gap-3 px-4 py-3">
      <div className="size-10 rounded-full bg-gray-200" />
      <div className="flex-1 space-y-2 pt-1">
        <div className="h-3 w-3/4 rounded bg-gray-200" />
        <div className="h-2.5 w-16 rounded bg-gray-200" />
      </div>
    </li>
  )
}

export default Notifications
