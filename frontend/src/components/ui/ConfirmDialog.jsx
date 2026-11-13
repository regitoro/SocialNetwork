import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { TriangleAlert } from 'lucide-react'
import { getErrorMessage } from '../../api/axios.js'
import { useClickOutside } from '../../hooks/useClickOutside.js'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll.js'

// Modal de confirmación reutilizable.
// onConfirm puede ser async: mientras corre se muestra loadingLabel; si falla, el error aparece en el modal
// y el modal se queda abierto. Si sale bien, se cierra solo (onClose).
//
// <ConfirmDialog open={open} title="¿Eliminar?" message="..." onConfirm={borrar} onClose={() => setOpen(false)} />
function ConfirmDialog({ open, ...props }) {
  // Solo se monta cuando está abierto: así cada vez empieza sin errores ni "cargando"
  if (!open) return null
  return createPortal(<DialogContent {...props} />, document.body)
}

function DialogContent({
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
  const panelRef = useRef(null)
  const cancelRef = useRef(null)
  const titleId = useId()

  // Mientras se procesa no se puede cerrar (ni con Escape ni tocando fuera)
  const close = useCallback(() => {
    if (!submitting) onClose()
  }, [submitting, onClose])

  useClickOutside(panelRef, close)
  useLockBodyScroll(true)

  // El foco empieza en "Cancelar": la opción segura en una acción destructiva
  useEffect(() => {
    cancelRef.current?.focus()
  }, [])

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4">
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl"
      >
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

        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={close}
            disabled={submitting}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
              danger ? 'bg-red-600 hover:bg-red-700' : 'bg-primary hover:bg-primary-dark'
            }`}
          >
            {submitting ? loadingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ConfirmDialog
