import { useId, useRef, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { getErrorMessage } from '../../api/axios.js'
import Modal from './Modal.jsx'

// Modal de confirmación reutilizable (usa Modal como base).
// onConfirm puede ser async: mientras corre se muestra loadingLabel; si falla, el error aparece en el modal
// y el modal se queda abierto. Si sale bien, se cierra solo (onClose).
//
// <ConfirmDialog open={open} title="¿Eliminar?" message="..." onConfirm={borrar} onClose={() => setOpen(false)} />
function ConfirmDialog({ open, ...props }) {
  // Solo se monta abierto: así cada vez empieza sin errores ni "cargando"
  return open ? <ConfirmContent {...props} /> : null
}

function ConfirmContent({
  title,
  message,
  confirmLabel = 'Eliminar',
  loadingLabel = 'Eliminando...',
  cancelLabel = 'Cancelar',
  danger = true,
  onConfirm,
  onClose,
}) {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const cancelRef = useRef(null)
  const titleId = useId()

  const handleConfirm = async () => {
    setSubmitting(true)
    setError('')
    try {
      await onConfirm()
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      closeDisabled={submitting} // mientras se procesa no se cierra (ni con Escape ni tocando fuera)
      role="alertdialog"
      size="sm"
      labelledBy={titleId}
      initialFocusRef={cancelRef} // el foco empieza en "Cancelar": la opción segura
    >
      <div className="p-5">
        <div className="flex gap-3">
          {danger && (
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
              <TriangleAlert className="size-5" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-gray-900">
              {title}
            </h2>
            {message && <p className="mt-1 text-sm text-gray-600">{message}</p>}
          </div>
        </div>

        {error && <p className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-700">{error}</p>}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-line-strong px-4 py-2 text-sm font-medium text-gray-700 hover:bg-white/[0.04] disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
              danger ? 'bg-red-600 hover:bg-red-500' : 'bg-primary hover:brightness-110'
            }`}
          >
            {submitting ? loadingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export default ConfirmDialog
