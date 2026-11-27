import { LoaderCircle } from 'lucide-react'
import { AUTH_NOTICE_TONES, AUTH_PRIMARY_BUTTON } from './authStyles.js'

// Botón de envío dorado: se deshabilita y muestra un spinner y loadingText mientras carga
export function AuthSubmitButton({ loading, loadingText, children }) {
  return (
    <button type="submit" disabled={loading} className={AUTH_PRIMARY_BUTTON}>
      {loading && <LoaderCircle size={18} aria-hidden="true" className="motion-safe:animate-spin" />}
      {loading ? loadingText : children}
    </button>
  )
}

// Aviso dentro de la tarjeta (tone: success | warning | error)
export function AuthNotice({ role = 'alert', tone, children }) {
  return (
    <p role={role} className={`mb-6 rounded-r-lg border-l-2 px-3.5 py-3 text-sm leading-relaxed ${AUTH_NOTICE_TONES[tone]}`}>
      {children}
    </p>
  )
}
