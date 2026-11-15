// Mismas reglas que valida el backend (auth.controller.js), para avisar antes de enviar.
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const MIN_PASSWORD = 8
// Mínimo 3: el buscador exige al menos 2 caracteres, así que un username más corto nunca se encontraría
export const MIN_USERNAME = 3
export const MAX_USERNAME = 100

export function validateEmail(email) {
  if (!email.trim()) return 'El email es obligatorio'
  if (!EMAIL_REGEX.test(email.trim())) return 'El email no es válido'
  return null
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
