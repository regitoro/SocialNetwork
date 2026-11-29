import { useCallback, useRef, useState } from 'react'
import { Check, ChevronDown, Clock, Loader2, UserCheck, UserMinus, UserPlus, X } from 'lucide-react'
import * as friendsApi from '../../api/friends.js'
import { getErrorMessage } from '../../api/axios.js'
import { FRIENDSHIP } from '../../constants/friends.js'
import { useFriendRequests } from '../../context/FriendRequestsContext.jsx'
import { useClickOutside } from '../../hooks/useClickOutside.js'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import { buttonClasses } from '../ui/buttonStyles.js'

// Botones del sistema de diseño (ver DESIGN.md → Botones)
const PRIMARY = buttonClasses({ variant: 'primary', size: 'sm' })
const SECONDARY = buttonClasses({ variant: 'secondary', size: 'sm' })
const MENU_ITEM = 'mx-1 flex w-[calc(100%-0.5rem)] items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-red-400 hover:bg-red-500/10'

// Botón de amistad según friendship_status. Lo usan el perfil y las listas de /amigos.
// - userId, username: la otra persona.  status, requestId: lo que mandó el backend.
// - onChange(result): se llama con { user_id, friendship_status, request_id } que devuelve la API,
//   para que quien lo usa se actualice con el valor real.
function FriendButton({ userId, name, status, requestId, onChange }) {
  const { refreshUnreadCount } = useFriendRequests()
  const [busy, setBusy] = useState(null) // qué acción está en curso: 'send' | 'accept' | 'reject' | ...
  const [error, setError] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmingRemove, setConfirmingRemove] = useState(false)
  const menuRef = useRef(null)

  const closeMenu = useCallback(() => setMenuOpen(false), [])
  useClickOutside(menuRef, closeMenu, menuOpen)

  // Corre una acción de la API. Las de una solicitud recibida también actualizan el contador del menú.
  const run = async (name, request, { updatesCounter = false } = {}) => {
    setBusy(name)
    setError('')
    closeMenu()
    try {
      const result = await request()
      onChange(result)
      if (updatesCounter) refreshUnreadCount()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  // Igual que run, pero lanza el error para que ConfirmDialog lo muestre
  const removeFriend = async () => {
    const result = await friendsApi.removeFriend(userId)
    onChange(result)
  }

  const spinner = <Loader2 className="size-4 animate-spin" aria-hidden="true" />
  const icon = (name, Icon) => (busy === name ? spinner : <Icon className="size-4" aria-hidden="true" />)

  let content = null

  if (status === FRIENDSHIP.NONE) {
    content = (
      <button
        type="button"
        disabled={Boolean(busy)}
        onClick={() => run('send', () => friendsApi.sendFriendRequest(userId))}
        className={PRIMARY}
      >
        {icon('send', UserPlus)}
        Agregar amigo
      </button>
    )
  }

  if (status === FRIENDSHIP.PENDING_RECEIVED) {
    content = (
      <div className="flex gap-2">
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => run('accept', () => friendsApi.acceptFriendRequest(requestId), { updatesCounter: true })}
          className={PRIMARY}
        >
          {icon('accept', Check)}
          Aceptar
        </button>
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => run('reject', () => friendsApi.deleteFriendRequest(requestId), { updatesCounter: true })}
          className={SECONDARY}
        >
          {icon('reject', X)}
          Rechazar
        </button>
      </div>
    )
  }

  // "Solicitud enviada" y "Amigos ✓" abren un menú con la acción para deshacerlo
  if (status === FRIENDSHIP.PENDING_SENT || status === FRIENDSHIP.FRIENDS) {
    const isFriend = status === FRIENDSHIP.FRIENDS
    content = (
      <div ref={menuRef} className="relative">
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className={SECONDARY}
        >
          {isFriend ? icon('remove', UserCheck) : icon('cancel', Clock)}
          {isFriend ? 'Amigos ✓' : 'Solicitud enviada'}
          <ChevronDown className="size-4 text-gray-500" aria-hidden="true" />
        </button>
        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 z-20 mt-1 w-52 overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-[var(--shadow-float)]"
          >
            {isFriend ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeMenu()
                  setConfirmingRemove(true)
                }}
                className={MENU_ITEM}
              >
                <UserMinus className="size-4" aria-hidden="true" />
                Eliminar de mis amigos
              </button>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={() => run('cancel', () => friendsApi.deleteFriendRequest(requestId))}
                className={MENU_ITEM}
              >
                <X className="size-4" aria-hidden="true" />
                Cancelar solicitud
              </button>
            )}
          </div>
        )}
      </div>
    )
  }

  // self (o un estado desconocido): no hay botón
  if (!content) return null

  return (
    <div className="flex shrink-0 flex-col items-center gap-1 sm:items-end">
      {content}
      {error && (
        <p role="alert" className="max-w-56 text-center text-xs text-red-600 sm:text-right">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={confirmingRemove}
        title={`¿Eliminar a ${name} de tus amigos?`}
        message="Dejarás de ver sus publicaciones de nivel Amigos si su cuenta es privada. Puedes volver a enviarle una solicitud después."
        confirmLabel="Eliminar"
        onConfirm={removeFriend}
        onClose={() => setConfirmingRemove(false)}
      />
    </div>
  )
}

export default FriendButton
