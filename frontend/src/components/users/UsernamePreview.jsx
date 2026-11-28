import { EMAIL_NOT_USABLE_MESSAGE, usernameFromEmail } from '../../utils/username.js'

// Vista previa en vivo del nombre de usuario que se generará del correo: "Tu usuario será @regi123".
// Usa la misma regla que el backend (utils/username.js). Si ya se escribió la @ pero con ese correo no se puede crear
// una cuenta (ej. tiene "+"), lo avisa. Va dentro del hint del campo de correo (Registro y "Crear usuario").
// tone: 'auth' (texto blanco, pantallas de acceso) o 'app' (tema de la app).
function UsernamePreview({ email, tone = 'app' }) {
  if (!email.includes('@')) return null
  const username = usernameFromEmail(email)
  const strong = tone === 'auth' ? 'font-semibold text-white' : 'font-semibold text-gray-900'
  if (!username) {
    return <span className={`block ${tone === 'auth' ? 'text-amber-300' : 'text-amber-700'}`}>{EMAIL_NOT_USABLE_MESSAGE}</span>
  }
  return (
    <span className="block" aria-live="polite">
      Tu usuario será <span className={strong}>@{username}</span>
    </span>
  )
}

export default UsernamePreview
