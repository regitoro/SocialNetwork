import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import Toast from './Toast.jsx'

const TONES = {
  success: { icon: CircleCheck, color: 'text-green-600' },
  error: { icon: CircleAlert, color: 'text-red-600' },
  info: { icon: Info, color: 'text-amber-600' },
}

// Aviso flotante con un icono según el resultado de una acción (éxito, error o informativo).
// Para reiniciar su tiempo con un aviso nuevo, cambia su key. onClose debe ser estable (useCallback).
// <FeedbackToast key={toast.id} tone="success" text="Listo" onClose={closeToast} />
function FeedbackToast({ tone = 'success', text, onClose }) {
  const { icon: Icon, color } = TONES[tone] ?? TONES.success
  return (
    <Toast onClose={onClose}>
      <Icon className={`size-5 shrink-0 ${color}`} aria-hidden="true" />
      <span className="text-sm font-medium break-words text-gray-900">{text}</span>
    </Toast>
  )
}

export default FeedbackToast
