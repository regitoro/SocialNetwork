// Mismas reglas que valida el backend (auth.controller.js), para avisar antes de enviar.
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const MIN_PASSWORD = 8
// Mínimo 3: el buscador exige al menos 2 caracteres, así que un username más corto nunca se encontraría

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

// Nombre completo: la misma regla que el backend (readFullName en libs/auth.js). trim + espacios dobles → uno, de 3 a
// 150 caracteres, solo letras (con acentos y ñ), espacios, apóstrofes y guiones.
export const MIN_FULL_NAME = 3
export const MAX_FULL_NAME = 150
export const FULL_NAME_MESSAGE = 'Escribe tu nombre completo usando solo letras'
const FULL_NAME_REGEX = /^[\p{L}\p{M}][\p{L}\p{M} '’-]*$/u
export const normalizeFullName = (name) => name.trim().replace(/\s+/g, ' ')

export function validateFullName(value) {
  const name = normalizeFullName(value)
  if (!name) return 'El nombre completo es obligatorio'
  if (!FULL_NAME_REGEX.test(name)) return FULL_NAME_MESSAGE
  if (name.length < MIN_FULL_NAME || name.length > MAX_FULL_NAME) {
    return `El nombre completo debe tener entre ${MIN_FULL_NAME} y ${MAX_FULL_NAME} caracteres`
  }
  return null
}

// Quita los campos sin error: { email: null, password: 'x' } → { password: 'x' }
export function compactErrors(errors) {
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message))
}
