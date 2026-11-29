import { useId, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { getErrorMessage } from '../../api/axios.js'
import { MAX_REASON, MIN_REASON } from '../../constants/sports.js'
import Modal from '../ui/Modal.jsx'
import { INPUT_CLASS, LABEL_CLASS, SECONDARY_BUTTON } from './styles.js'

// Diálogo que pide un motivo antes de una acción (ej. rechazar una solicitud). onConfirm(reason) puede ser async:
// si falla, el error se muestra y el diálogo se queda abierto; si sale bien, se cierra.
// <ReasonDialog open title="Rechazar solicitud" confirmLabel="Rechazar" onConfirm={(reason) => ..} onClose={..} />
function ReasonDialog({ open, ...props }) {
  return open ? <ReasonContent {...props} /> : null
}

function ReasonContent({ title, message, label = 'Motivo', confirmLabel = 'Confirmar', onConfirm, onClose }) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()
  const inputId = useId()
  const inputRef = useRef(null)
  const trimmed = reason.trim()
  const canSubmit = trimmed.length >= MIN_REASON && !saving

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canSubmit) return
    setSaving(true)
    setError('')
    try {
      await onConfirm(trimmed)
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} closeDisabled={saving} size="sm" labelledBy={titleId} initialFocusRef={inputRef} role="alertdialog">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-5">
        <h2 id={titleId} className="text-lg font-semibold text-gray-900">
          {title}
        </h2>
        {message && <p className="text-sm text-gray-600">{message}</p>}
        <div>
          <label htmlFor={inputId} className={LABEL_CLASS}>
            {label}
          </label>
          <textarea
            id={inputId}
            ref={inputRef}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={MAX_REASON}
            rows={3}
            disabled={saving}
            className={INPUT_CLASS}
          />
          <p className="mt-1 text-xs text-gray-500">Mínimo {MIN_REASON} caracteres. La persona lo verá en "Mis apartados".</p>
        </div>
        {error && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-700">{error}</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={saving} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export default ReasonDialog
