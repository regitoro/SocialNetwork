import api from './axios.js'

// Cada función devuelve directamente el JSON del backend (response.data).

// Configuración pública (sin sesión) → { allowed_email_domains: ['uvaq.edu.mx'] }
export async function getConfig() {
  const { data } = await api.get('/auth/config')
  return data
}

// → { token, user } (403 si la cuenta está suspendida o pendiente de aprobación, con su mensaje)
export async function login(email, password) {
  const { data } = await api.post('/auth/login', { email, password })
  return data
}

// data: { username, email, password, birthdate? } → { pending: true } (sin token: un Administrador debe aprobarla)
export async function register(data) {
  const { data: response } = await api.post('/auth/register', data)
  return response
}

// → { user } del dueño del token (user.must_change_password: debe cambiar su contraseña temporal)
export async function getMe() {
  const { data } = await api.get('/auth/me')
  return data
}

// → { token, user } (token NUEVO: las demás sesiones se cierran)
export async function changePassword(currentPassword, newPassword) {
  const { data } = await api.post('/auth/change-password', {
    current_password: currentPassword,
    new_password: newPassword,
  })
  return data
}

// → { message } SIEMPRE el mismo, exista o no el correo (el enlace llega por correo simulado)
export async function forgotPassword(email) {
  const { data } = await api.post('/auth/forgot-password', { email })
  return data
}

// → { valid: true } o error 400 si el enlace no sirve
export async function checkResetToken(token) {
  const { data } = await api.get(`/auth/reset-password/${encodeURIComponent(token)}`)
  return data
}

// → { message }
export async function resetPassword(token, newPassword) {
  const { data } = await api.post(`/auth/reset-password/${encodeURIComponent(token)}`, { new_password: newPassword })
  return data
}
