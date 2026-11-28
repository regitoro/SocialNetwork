import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Handshake, Search } from 'lucide-react'
import * as friendsApi from '../../api/friends.js'
import { useFriendRequests } from '../../context/FriendRequestsContext.jsx'
import { profilePath } from '../../constants/users.js'
import { requestUserSearchFocus } from '../../utils/userSearchFocus.js'
import Avatar from '../ui/Avatar.jsx'
import Button from '../ui/Button.jsx'
import Card, { CardHeader } from '../ui/Card.jsx'
import UserName from '../ui/UserName.jsx'

const SHOWN = 5

// Widget del Feed: algunos de tus amigos (GET /users/me/friends) y, si hay, el aviso de solicitudes sin ver.
// TODO: "Amigos sugeridos" necesita un endpoint de sugerencias en el backend (todavía no existe).
// No pide la lista de solicitudes recibidas a propósito: ese endpoint las marca como leídas.
function FriendsWidget() {
  const { unreadCount } = useFriendRequests()
  const [state, setState] = useState({ friends: [], loaded: false })

  useEffect(() => {
    let cancelled = false
    friendsApi.getFriends({ limit: SHOWN }).then(
      (data) => !cancelled && setState({ friends: data.friends, loaded: true }),
      () => !cancelled && setState({ friends: [], loaded: true }),
    )
    return () => {
      cancelled = true
    }
  }, [])

  if (!state.loaded) return null

  return (
    <Card as="section" aria-labelledby="friends-widget-title" className="motion-safe:animate-fade-in">
      <CardHeader
        icon={Handshake}
        accent="friends"
        title="Amigos"
        titleId="friends-widget-title"
        action={
          <Link to="/amigos" className="shrink-0 text-[13px] font-medium text-link hover:underline">
            Ver todos
          </Link>
        }
      />

      {unreadCount > 0 && (
        <Link
          to="/amigos?tab=recibidas"
          data-accent="friends"
          className="mb-2 flex items-center gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-sm font-medium accent-soft accent-line accent-text transition-[filter] hover:brightness-125"
        >
          <span className="flex-1">
            {unreadCount === 1 ? 'Tienes 1 solicitud de amistad nueva' : `Tienes ${unreadCount} solicitudes de amistad nuevas`}
          </span>
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      )}

      {state.friends.length > 0 ? (
        <ul className="-mx-2 space-y-0.5">
          {state.friends.map((friend) => (
            <li key={friend.id}>
              <Link
                to={profilePath(friend.username)}
                className="flex items-center gap-3 rounded-[var(--radius-control)] px-2 py-1.5 transition-colors hover:bg-white/[0.04]"
              >
                <Avatar name={friend.full_name || friend.username} src={friend.avatar_url} />
                <span className="min-w-0 flex-1">
                  <UserName user={friend} link={false} layout="stacked" className="max-w-full" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="py-2 text-center">
          <p className="text-sm text-gray-500">Aún no tienes amigos. Busca a tus compañeros por su nombre.</p>
          <Button variant="secondary" size="sm" icon={Search} onClick={requestUserSearchFocus} className="mt-3">
            Buscar personas
          </Button>
        </div>
      )}
    </Card>
  )
}

export default FriendsWidget
