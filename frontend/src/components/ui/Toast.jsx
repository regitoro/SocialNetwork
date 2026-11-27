import { useEffect } from 'react'
import { X } from 'lucide-react'

// Aviso pequeño en una esquina que se cierra solo después de `duration` ms (o con la X).
// onClick (opcional): al tocar el aviso (ej. ir al enlace de la notificación).
// onClose debe ser estable (useCallback). Para reiniciar el tiempo con un aviso nuevo, cambia su key.
// <Toast onClose={close} onClick={goToLink}>Texto del aviso</Toast>
function Toast({ children, onClose, onClick, duration = 5000 }) {
  useEffect(() => {
    const timer = setTimeout(onClose, duration)
    return () => clearTimeout(timer)
  }, [onClose, duration])

  const content = onClick ? (
    <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-center gap-3 text-left">
      {children}
    </button>
  ) : (
    <div className="flex min-w-0 flex-1 items-center gap-3">{children}</div>
  )

  return (
    // En celular ocupa todo el ancho abajo; en pantallas grandes, la esquina inferior derecha
    <div role="status" aria-live="polite" className="fixed inset-x-4 bottom-4 z-50 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96">
      <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-surface p-3 shadow-lg">
        {content}
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar aviso"
          className="shrink-0 rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

export default Toast
