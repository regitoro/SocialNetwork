// Mismas reglas que valida el backend (auth.controller.js), para avisar antes de enviar.
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const MIN_PASSWORD = 8
// Mínimo 3: el buscador exige al menos 2 caracteres, así que un username más corto nunca se encontraría
export const MIN_USERNAME = 3
export const MAX_USERNAME = 100

// allowedDomains (opcional): en el registro y en "Crear usuario", los dominios de GET /auth/config
// (hooks/useAuthConfig). Sin la lista (todavía cargando) no se revisa el dominio: el backend lo valida igual.
export function validateEmail(email, { allowedDomains } = {}) {
  if (!email.trim()) return 'El email es obligatorio'
  if (!EMAIL_REGEX.test(email.trim())) return 'El email no es válido'
  if (allowedDomains && !isAllowedEmail(email, allowedDomains)) return emailDomainsMessage(allowedDomains)
  return null
}

// --- Correos institucionales: misma regla y mismos textos que backend/src/libs/auth.js ---
// Compara EXACTAMENTE lo que va después de la última @ (sin espacios y en minúsculas) con la lista de dominios
export function isAllowedEmail(email, allowedDomains) {
  const normalized = email.trim().toLowerCase()
  const at = normalized.lastIndexOf('@')
  return at > 0 && allowedDomains.includes(normalized.slice(at + 1))
}

const domainList = (allowedDomains) => allowedDomains.map((domain) => `@${domain}`).join(', ')

// Mismo mensaje que el 400 del backend
export function emailDomainsMessage(allowedDomains) {
  return `Solo se permiten correos institucionales (${domainList(allowedDomains)})`
}

// Texto de ayuda debajo del campo de email (sin la lista todavía: el texto general)
export function emailDomainsHint(allowedDomains) {
  return allowedDomains?.length ? `Usa tu correo institucional (${domainList(allowedDomains)})` : 'Usa tu correo institucional'
}

export function validatePassword(password, { checkLength = true } = {}) {
  if (!password) return 'La contraseña es obligatoria'
  if (checkLength && password.length < MIN_PASSWORD) {
    return `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`
  }
  return null
}

export function validateUsername(username) {
  if (!username.trim()) return 'El nombre de usuario es obligatorio'
  if (username.trim().length < MIN_USERNAME) {
    return `El nombre de usuario debe tener al menos ${MIN_USERNAME} caracteres`
  }
  if (username.trim().length > MAX_USERNAME) {
    return `El nombre de usuario debe tener máximo ${MAX_USERNAME} caracteres`
  }
  return null
}

// Quita los campos sin error: { email: null, password: 'x' } → { password: 'x' }
export function compactErrors(errors) {
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message))
}
