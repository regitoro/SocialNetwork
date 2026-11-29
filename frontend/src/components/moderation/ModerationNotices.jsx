import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Loader2, TriangleAlert } from 'lucide-react'
import * as moderationApi from '../../api/moderation.js'
import { getErrorMessage } from '../../api/axios.js'
import { useSocket } from '../../context/SocketContext.jsx'
import { MODERATION_NOTIFICATION_TYPES, NOTIFICATION_EVENTS } from '../../constants/notifications.js'
import { SUSPENSION_NOTICE } from '../../constants/moderation.js'
import Modal from '../ui/Modal.jsx'
import ModerationActionCard from './ModerationActionCard.jsx'

// Avisos de moderación sin confirmar (montado una vez en MainLayout).
// - Al entrar (con sesión) pide los pendientes (GET /users/me/moderation/pending) y vuelve a pedirlos cuando llega
//   por socket una notificación moderation_warning o content_removed (o al recuperar la conexión).
// - Si hay alguno, muestra un modal que NO se puede cerrar (ni con Escape ni tocando fuera) hasta presionar
//   "Entendido" (PATCH .../acknowledge). Si hay varios, se muestran uno tras otro, del más antiguo al más nuevo.
function ModerationNotices() {
  const socket = useSocket()
  const [pending, setPending] = useState([])

  const load = useCallback(() => {
    moderationApi.getPendingActions().then(setPending, () => {}) // si falla, se intenta con el siguiente aviso
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!socket) return
    const handleNew = ({ notification }) => {
      if (MODERATION_NOTIFICATION_TYPES.includes(notification.type)) load()
    }
    socket.on(NOTIFICATION_EVENTS.NEW, handleNew)
    socket.io.on('reconnect', load)
    return () => {
      socket.off(NOTIFICATION_EVENTS.NEW, handleNew)
      socket.io.off('reconnect', load)
    }
  }, [socket, load])

  const current = pending[0]
  if (!current) return null

  return (
    <ModerationNoticeModal
      key={current.id} // cada aviso empieza sin "cargando" ni errores
      action={current}
      remaining={pending.length - 1}
      onAcknowledged={() => setPending((prev) => prev.filter((a) => a.id !== current.id))}
    />
  )
}

function ModerationNoticeModal({ action, remaining, onAcknowledged }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()
  const buttonRef = useRef(null)

  const acknowledge = async () => {
    setSaving(true)
    setError('')
    try {
      await moderationApi.acknowledge(action.id)
      onAcknowledged()
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    // closeDisabled: no se cierra con Escape ni tocando fuera; solo con "Entendido"
    <Modal open onClose={() => {}} closeDisabled role="alertdialog" size="sm" labelledBy={titleId} initialFocusRef={buttonRef}>
      <div className="space-y-4 p-5">
        <h2 id={titleId} className="text-lg font-semibold text-gray-900">
          Aviso de moderación
        </h2>
        <ModerationActionCard action={action} compact />
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {SUSPENSION_NOTICE}
        </p>
        {error && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-700">{error}</p>}
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-gray-500">{remaining > 0 && `${remaining} aviso${remaining === 1 ? '' : 's'} más`}</p>
          <button
            ref={buttonRef}
            type="button"
            onClick={acknowledge}
            disabled={saving}
            className="flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60"
          >
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Entendido
          </button>
        </div>
      </div>
    </Modal>
  )
}

export default ModerationNotices
