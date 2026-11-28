import { ShieldAlert, Trash2 } from 'lucide-react'
import { MODERATION_TYPES, SNAPSHOT_PREVIEW_LENGTH, moderationTitle } from '../../constants/moderation.js'
import { formatDateTime } from '../../utils/timeAgo.js'

// Recorta la copia del contenido para el aviso emergente (en el historial se ve completa)
const truncate = (text, max) => (text.length > max ? `${text.slice(0, max).trimEnd()}…` : text)

// Un aviso de moderación: "Recibiste una advertencia por: Spam" o "Se eliminó tu publicación por: Spam", el mensaje
// del moderador y la copia del contenido. Lo usan el aviso emergente (ModerationNotices), la página
// /avisos-moderacion y el historial del panel de administración.
// - compact: recorta la copia del contenido (aviso emergente).
// - footer (opcional): algo extra al final (ej. quién lo envió, en el panel).
function ModerationActionCard({ action, compact = false, footer }) {
  const warning = action.type === MODERATION_TYPES.WARNING
  const Icon = warning ? ShieldAlert : Trash2
  const snapshot = action.content_snapshot
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3">
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
            warning ? 'bg-amber-100 text-amber-600' : 'bg-red-100 text-red-600'
          }`}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-gray-900">{moderationTitle(action)}</p>
          <p className="text-xs text-gray-500">{formatDateTime(action.created_at)}</p>
        </div>
      </div>

      {action.message && (
        <div>
          <p className="mb-0.5 text-xs font-semibold tracking-wide text-gray-500 uppercase">Mensaje del moderador</p>
          <p className="text-sm break-words whitespace-pre-wrap text-gray-800">{action.message}</p>
        </div>
      )}

      {snapshot && (
        <div>
          <p className="mb-0.5 text-xs font-semibold tracking-wide text-gray-500 uppercase">
            {warning ? 'Contenido' : 'Contenido eliminado'}
          </p>
          <p
            className={`rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm break-words whitespace-pre-wrap text-gray-700 ${
              compact ? '' : 'max-h-48 overflow-y-auto'
            }`}
          >
            {compact ? truncate(snapshot, SNAPSHOT_PREVIEW_LENGTH) : snapshot}
          </p>
        </div>
      )}

      {footer}
    </div>
  )
}

export default ModerationActionCard
