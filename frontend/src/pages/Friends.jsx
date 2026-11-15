import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Inbox, RefreshCw, Send, UsersRound } from 'lucide-react'
import * as friendsApi from '../api/friends.js'
import { FRIENDSHIP, REQUEST_TYPES } from '../constants/friends.js'
import { useFriendRequests } from '../context/FriendRequestsContext.jsx'
import { useCursorList } from '../hooks/useCursorList.js'
import { useDelayedFlag } from '../hooks/useDelayedFlag.js'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll.js'
import { timeAgo } from '../utils/timeAgo.js'
import PageHeader from '../components/PageHeader.jsx'
import CountBadge from '../components/ui/CountBadge.jsx'
import FriendButton from '../components/users/FriendButton.jsx'
import UserListItem from '../components/users/UserListItem.jsx'

// Pestañas de la página. La activa se guarda en la URL (?tab=recibidas) para poder enlazarla.
const TABS = [
  { id: 'amigos', label: 'Mis amigos' },
  { id: 'recibidas', label: 'Solicitudes recibidas' },
  { id: 'enviadas', label: 'Solicitudes enviadas' },
]

// Página /amigos: tus amigos y tus solicitudes pendientes
function Friends() {
  const { unreadCount } = useFriendRequests()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = TABS.some((t) => t.id === searchParams.get('tab')) ? searchParams.get('tab') : 'amigos'

  // Pestañas que ya se abrieron: se quedan montadas (solo se ocultan) para que al volver a una se vea
  // al instante, sin vaciarse ni mostrar "cargando". Una pestaña se monta la primera vez que se abre
  // (así las solicitudes recibidas solo se marcan como leídas cuando de verdad las ves).
  const [visited, setVisited] = useState(() => new Set([tab]))
  if (!visited.has(tab)) setVisited(new Set(visited).add(tab)) // ajuste durante el render (patrón de React)

  return (
    <>
      <PageHeader title="Amigos" />

      {/* La línea gris de abajo es una sombra interior (no un borde) para que la línea de la pestaña activa
          quede encima sin márgenes negativos: así la fila no se desborda ni hace aparecer una barra de scroll. */}
      <div
        role="tablist"
        aria-label="Secciones de amigos"
        className="mb-4 flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-gray-200)] [scrollbar-width:none]"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setSearchParams(t.id === 'amigos' ? {} : { tab: t.id }, { replace: true })}
            className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap ${
              tab === t.id
                ? 'border-primary text-primary'
                : 'border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900'
            }`}
          >
            {t.label}
            {t.id === 'recibidas' && <CountBadge count={unreadCount} label={`${unreadCount} sin leer`} />}
          </button>
        ))}
      </div>

      {visited.has('amigos') && <FriendsTab active={tab === 'amigos'} />}
      {visited.has('recibidas') && <RequestsTab active={tab === 'recibidas'} type={REQUEST_TYPES.RECEIVED} />}
      {visited.has('enviadas') && <RequestsTab active={tab === 'enviadas'} type={REQUEST_TYPES.SENT} />}
    </>
  )
}

// Al VOLVER a una pestaña que ya estaba cargada, la actualiza en silencio (ej. si aceptaste una solicitud,
// el amigo nuevo aparece en "Mis amigos"). La primera vez no hace nada: ya la cargó useCursorList.
function useRefreshOnReturn(active, refresh) {
  const wasActive = useRef(active)
  useEffect(() => {
    if (active && !wasActive.current) refresh()
    wasActive.current = active
  }, [active, refresh])
}

function FriendsTab({ active }) {
  const list = useCursorList(friendsApi.getFriends, 'friends')
  useRefreshOnReturn(active, list.refresh)

  return (
    <UserList
      active={active}
      list={list}
      empty={{ icon: UsersRound, title: 'Aún no tienes amigos', text: 'Busca a alguien en la barra de arriba y envíale una solicitud.' }}
      renderItem={(friend) => (
        <UserListItem key={friend.id} user={friend}>
          <FriendButton
            userId={friend.id}
            username={friend.username}
            status={FRIENDSHIP.FRIENDS}
            // Si lo eliminas, sale de la lista
            onChange={(result) => result.friendship_status !== FRIENDSHIP.FRIENDS && list.removeItem(friend.id)}
          />
        </UserListItem>
      )}
    />
  )
}

// type: REQUEST_TYPES.RECEIVED | REQUEST_TYPES.SENT
function RequestsTab({ active, type }) {
  const { refreshUnreadCount } = useFriendRequests()
  const received = type === REQUEST_TYPES.RECEIVED

  // Al pedir las recibidas el backend las marca como leídas: después se actualiza el contador del menú
  const fetchPage = useCallback(
    async (options) => {
      const data = await friendsApi.getFriendRequests(type, options)
      if (received) refreshUnreadCount()
      return data
    },
    [type, received, refreshUnreadCount],
  )
  const list = useCursorList(fetchPage, 'requests')
  useRefreshOnReturn(active, list.refresh)

  const empty = received
    ? { icon: Inbox, title: 'No tienes solicitudes pendientes', text: 'Cuando alguien te envíe una solicitud aparecerá aquí.' }
    : { icon: Send, title: 'No has enviado solicitudes', text: 'Las solicitudes que envíes y sigan pendientes aparecerán aquí.' }

  return (
    <UserList
      active={active}
      list={list}
      empty={empty}
      renderItem={(request) => (
        <UserListItem
          key={request.id}
          user={request.user}
          subtitle={timeAgo(request.created_at)}
          highlight={received && !request.is_read} // las que no habías visto
        >
          <FriendButton
            userId={request.user.id}
            username={request.user.username}
            status={received ? FRIENDSHIP.PENDING_RECEIVED : FRIENDSHIP.PENDING_SENT}
            requestId={request.id}
            // Aceptar, rechazar o cancelar: la solicitud ya no está pendiente y sale de la lista
            onChange={() => list.removeItem(request.id)}
          />
        </UserListItem>
      )}
    />
  )
}

// Lista con scroll infinito, filas de carga, error con "Reintentar" y estado vacío.
// list: lo que devuelve useCursorList. renderItem(item) → <UserListItem />
// active: si es false, la lista sigue montada pero oculta (hidden) y no pide más páginas.
function UserList({ active, list, empty, renderItem }) {
  const sentinelRef = useInfiniteScroll(list.loadMore, {
    enabled: active && list.hasMore && !list.loading && !list.error,
  })
  // Las filas de carga solo aparecen si la respuesta tarda; si llega rápido no se ven (sin parpadeo)
  const showSkeleton = useDelayedFlag(list.loading, 250)
  const EmptyIcon = empty.icon

  if (list.isEmpty) {
    return (
      <div
        hidden={!active}
        className="flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center"
      >
        <EmptyIcon className="size-10 text-gray-400" aria-hidden="true" />
        <p className="mt-3 font-semibold text-gray-900">{empty.title}</p>
        <p className="mt-1 text-sm text-gray-500">{empty.text}</p>
      </div>
    )
  }

  return (
    <div hidden={!active} className="space-y-4">
      {(list.items.length > 0 || showSkeleton) && (
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white shadow-sm">
          {list.items.map(renderItem)}
          {showSkeleton &&
            Array.from({ length: list.items.length === 0 ? 3 : 1 }, (_, index) => <UserRowSkeleton key={index} />)}
        </ul>
      )}

      {list.error && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm text-red-700">No se pudo cargar la lista. {list.error}</p>
          <button
            type="button"
            onClick={list.loadMore}
            className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-100"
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

function UserRowSkeleton() {
  return (
    <li aria-hidden="true" className="flex animate-pulse items-center gap-3 p-4">
      <div className="size-10 rounded-full bg-gray-200" />
      <div className="flex-1 space-y-2">
        <div className="h-3 w-32 rounded bg-gray-200" />
        <div className="h-2.5 w-20 rounded bg-gray-200" />
      </div>
    </li>
  )
}

export default Friends
