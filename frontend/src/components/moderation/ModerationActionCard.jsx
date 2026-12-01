import { useState } from 'react'
import { ShieldAlert, Trash2 } from 'lucide-react'
import { MODERATION_TYPES, SNAPSHOT_PREVIEW_LENGTH, moderationTitle } from '../../constants/moderation.js'
import { formatDateTime } from '../../utils/timeAgo.js'
import ImageCarousel from '../ui/ImageCarousel.jsx'
import ImageViewer from '../ui/ImageViewer.jsx'

// Recorta la copia del contenido para el aviso emergente (en el historial se ve completa)
const truncate = (text, max) => (text.length > max ? `${text.slice(0, max).trimEnd()}…` : text)

// Imágenes del contenido del aviso (el backend las conserva aunque el contenido se haya borrado).
// - compact (aviso emergente): ImageCarousel pequeño; al tocar una imagen se abre ImageViewer.
// - normal (página e historial): miniaturas que abren ImageViewer en esa imagen.
function ActionImages({ images, compact }) {
  const [viewerIndex, setViewerIndex] = useState(null)
  if (compact) {
    return (
      <div className="w-full max-w-60 overflow-hidden rounded-lg border border-line">
        <ImageCarousel images={images} alt="Imagen del contenido" fit="contain" ratio={1} />
      </div>
    )
  }
  return (
    <>
      <ul className="flex flex-wrap gap-2">
        {images.map((image, index) => (
          <li key={image.id}>
            <button
              type="button"
              onClick={() => setViewerIndex(index)}
              aria-label={`Ver imagen ${index + 1} de ${images.length}`}
              className="block size-20 overflow-hidden rounded-lg border border-line bg-gray-100 transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <img src={image.url} alt="" loading="lazy" className="size-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
      {viewerIndex !== null && (
        <ImageViewer images={images} startIndex={viewerIndex} onClose={() => setViewerIndex(null)} />
      )}
    </>
  )
}

// Un aviso de moderación: "Recibiste una advertencia por: Spam" o "Se eliminó tu publicación por: Spam", el mensaje
// del moderador, la copia del contenido y sus imágenes (action.images). Lo usan el aviso emergente (ModerationNotices), la página
// /avisos-moderacion y el historial del panel de administración.
// - compact: recorta la copia del contenido (aviso emergente).
// - footer (opcional): algo extra al final (ej. quién lo envió, en el panel).
function ModerationActionCard({ action, compact = false, footer }) {
  const warning = action.type === MODERATION_TYPES.WARNING
  const Icon = warning ? ShieldAlert : Trash2
  const snapshot = action.content_snapshot
  const images = action.images ?? []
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
          <p className="mb-0.5 text-xs font-semibold text-gray-500">Mensaje del moderador</p>
          <p className="text-sm break-words whitespace-pre-wrap text-gray-800">{action.message}</p>
        </div>
      )}

      {(snapshot || images.length > 0) && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-gray-500">{warning ? 'Contenido' : 'Contenido eliminado'}</p>
          {snapshot && (
            <p
              className={`rounded-lg border border-line bg-gray-50 p-3 text-sm break-words whitespace-pre-wrap text-gray-700 ${
                compact ? '' : 'max-h-48 overflow-y-auto'
              }`}
            >
              {compact ? truncate(snapshot, SNAPSHOT_PREVIEW_LENGTH) : snapshot}
            </p>
          )}
          {images.length > 0 && <ActionImages images={images} compact={compact} />}
        </div>
      )}

      {footer}
    </div>
  )
}

export default ModerationActionCard
