import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, ShieldAlert, X } from 'lucide-react'
import * as adminApi from '../../api/admin.js'
import { getErrorMessage } from '../../api/axios.js'
import { WARNINGS_HIGHLIGHT } from '../../constants/moderation.js'
import { profilePath } from '../../constants/users.js'
import Modal from '../ui/Modal.jsx'
import ModerationActionCard from '../moderation/ModerationActionCard.jsx'
import { displayName } from '../../utils/username.js'

// Columna "Advertencias" del panel (UsersTab): el número de advertencias de moderación del usuario (warnings_count,
// lo manda GET /admin/users), resaltado en rojo desde WARNINGS_HIGHLIGHT. Al tocarlo se abre su historial.
export function WarningsButton({ user, onClick }) {
  const count = user.warnings_count ?? 0
  const highlight = count >= WARNINGS_HIGHLIGHT
  return (
    <button
      type="button"
      onClick={onClick}
      title="Ver el historial de avisos de moderación"
      aria-label={`${count} advertencias de ${displayName(user)}. Ver historial de avisos`}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums hover:underline ${
        highlight ? 'bg-red-100 text-red-700' : count > 0 ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-600'
      }`}
    >
      {highlight && <ShieldAlert className="size-3.5" aria-hidden="true" />}
      {count}
    </button>
  )
}

// Historial de avisos de moderación de un usuario (GET /admin/users/:id/moderation): advertencias y contenido
// eliminado, con quién los envió. Nunca se muestra quién reportó (el backend no lo manda).
// <UserModerationModal user={user | null} onClose={..} />
export function UserModerationModal({ user, onClose }) {
  return user ? <HistoryModal key={user.id} user={user} onClose={onClose} /> : null
}

function HistoryModal({ user, onClose }) {
  const titleId = useId()
  const [reloadKey, setReloadKey] = useState(0)
  const [state, setState] = useState({ key: null, actions: [], error: '' })
  const loading = state.key !== reloadKey

  useEffect(() => {
    let cancelled = false
    adminApi.getUserModeration(user.id).then(
      (actions) => !cancelled && setState({ key: reloadKey, actions, error: '' }),
      (err) => !cancelled && setState({ key: reloadKey, actions: [], error: getErrorMessage(err) }),
    )
    return () => {
      cancelled = true
    }
  }, [user.id, reloadKey])

  return (
    <Modal open onClose={onClose} labelledBy={titleId}>
      <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 id={titleId} className="min-w-0 truncate text-lg font-semibold text-gray-900">
          Avisos de moderación de {displayName(user)}
        </h2>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-gray-500 hover:bg-white/[0.06]">
          <X className="size-5" aria-hidden="true" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-5">
        {loading ? (
          <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-gray-200" aria-label="Cargando" />
        ) : state.error ? (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-red-500/10 p-4 text-sm text-red-700">
            <span>No se pudo cargar el historial. {state.error}</span>
            <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="flex shrink-0 items-center gap-1.5 font-semibold hover:underline">
              <RefreshCw className="size-4" aria-hidden="true" />
              Reintentar
            </button>
          </div>
        ) : state.actions.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">Este usuario no tiene avisos de moderación.</p>
        ) : (
          <ul className="space-y-3 motion-safe:animate-fade-in">
            {state.actions.map((action) => (
              <li key={action.id} className="rounded-[var(--radius-card)] border border-line p-4">
                <ModerationActionCard
                  action={action}
                  footer={
                    <p className="text-xs text-gray-500">
                      Enviado por{' '}
                      {action.moderator ? (
                        <Link to={profilePath(action.moderator.username)} className="font-medium text-link hover:underline">
                          {displayName(action.moderator)}
                        </Link>
                      ) : (
                        'una cuenta eliminada'
                      )}
                      {action.report_id && ` · Desde el reporte #${action.report_id}`}
                      {' · '}
                      {action.acknowledged_at ? 'Confirmado por el usuario' : 'Sin confirmar'}
                    </p>
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}
