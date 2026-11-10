import api from './axios.js'

// Cada función devuelve directamente el JSON del backend (response.data).

// → { token, user }
export async function login(email, password) {
  const { data } = await api.post('/auth/login', { email, password })
  return data
}

// data: { username, email, password, birthdate? } → { user }
export async function register(data) {
  const { data: response } = await api.post('/auth/register', data)
  return response
}

// → { user } del dueño del token
export async function getMe() {
  const { data } = await api.get('/auth/me')
  return data
}
