import { useId, useRef, useState } from 'react'
import { Loader2, ShieldAlert, TriangleAlert } from 'lucide-react'
import { getErrorMessage } from '../../api/axios.js'
import { CATEGORY_OPTIONS } from '../../constants/reports.js'
import { MAX_MODERATION_MESSAGE } from '../../constants/moderation.js'
import Modal from './Modal.jsx'

// Diálogo de los moderadores (Administrador o admin de un grupo): elegir el motivo (las categorías de los reportes),
// un mensaje opcional para el autor y, si se pide, la casilla "Enviar también una advertencia".
// Lo usan "Enviar advertencia" y "Eliminar contenido" de un reporte, y DeleteContentDialog al borrar contenido ajeno.
// onConfirm({ reason_category, message, also_warn? }) puede ser async: si falla, el error se muestra aquí y el
// diálogo se queda abierto; si sale bien, se cierra solo.
//
// <ModerationDialog open title="¿Eliminar la publicación?" description="..." onConfirm={borrar} onClose={cerrar} />
// - alsoWarnOption: muestra la casilla "Enviar también una advertencia" (solo en "Eliminar contenido" de un reporte).
// - danger: botón rojo (eliminar) o azul (advertencia).
function ModerationDialog({ open, ...props }) {
  // Solo se monta abierto: cada vez empieza sin motivo, sin mensaje y sin errores
  return open ? <ModerationForm {...props} /> : null
}

function ModerationForm({
  title,
  description,
  confirmLabel = 'Eliminar',
  loadingLabel = 'Eliminando...',
  danger = true,
  alsoWarnOption = false,
  onConfirm,
  onClose,
}) {
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [alsoWarn, setAlsoWarn] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()
  const fieldId = useId()
  const selectRef = useRef(null)

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!reason || submitting) return
    setSubmitting(true)
    setError('')
    try {
      await onConfirm({
        reason_category: reason,
        message: message.trim() || null,
        ...(alsoWarnOption && { also_warn: alsoWarn }),
      })
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      setSubmitting(false)
    }
  }

  const Icon = danger ? TriangleAlert : ShieldAlert

  return (
    <Modal open onClose={onClose} closeDisabled={submitting} role="alertdialog" size="sm" labelledBy={titleId} initialFocusRef={selectRef}>
      <form onSubmit={handleSubmit} className="p-5">
        <div className="flex gap-3">
          <span
            className={`flex size-10 shrink-0 items-center justify-center rounded-full ${danger ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'}`}
          >
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-gray-900">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm text-gray-600">{description}</p>}
          </div>
        </div>

        <fieldset disabled={submitting} className="mt-4 space-y-3">
          <div>
            <label htmlFor={`${fieldId}-reason`} className="mb-1 block text-sm font-medium text-gray-700">
              Motivo <span className="text-red-600" aria-hidden="true">*</span>
            </label>
            <select
              id={`${fieldId}-reason`}
              ref={selectRef}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-gray-900 focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
            >
              <option value="" disabled>
                Elige un motivo
              </option>
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${fieldId}-message`} className="mb-1 block text-sm font-medium text-gray-700">
              Mensaje para el autor (opcional)
            </label>
            <textarea
              id={`${fieldId}-message`}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={MAX_MODERATION_MESSAGE}
              rows={3}
              placeholder="Explica brevemente qué norma no se cumplió"
              className="w-full resize-none rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-gray-900 focus:border-primary focus:ring-2 focus:ring-primary/30 focus:outline-none"
            />
            <p className="mt-0.5 text-right text-xs text-gray-500">
              {message.length}/{MAX_MODERATION_MESSAGE}
            </p>
          </div>
          {alsoWarnOption && (
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={alsoWarn}
                onChange={(e) => setAlsoWarn(e.target.checked)}
                className="mt-0.5 size-4 rounded border-line-strong accent-primary"
              />
              Enviar también una advertencia
            </label>
          )}
          <p className="text-xs text-gray-500">El autor recibirá un aviso con el motivo y tu mensaje. Nunca sabrá quién lo reportó.</p>
        </fieldset>

        {error && <p className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-700">{error}</p>}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-line-strong px-4 py-2 text-sm font-medium text-gray-700 hover:bg-white/[0.04] disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!reason || submitting}
            className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
              danger ? 'bg-red-600 hover:bg-red-500' : 'bg-primary hover:brightness-110'
            }`}
          >
            {submitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {submitting ? loadingLabel : confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export default ModerationDialog
