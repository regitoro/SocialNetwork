import api from './axios.js'

// Una función por endpoint de /api/users.

// → [{ id, username, role, avatar_url }] (máximo 10)
// signal (opcional): para cancelar la búsqueda si el usuario sigue escribiendo
export async function searchUsers(q, { signal } = {}) {
  const { data } = await api.get('/users/search', { params: { q }, signal })
  return data.users
}

// Perfil público → { id, username, role, avatar_url, bio, is_private, created_at, posts_count, is_me, birthdate? }
export async function getProfile(username) {
  const { data } = await api.get(`/users/${encodeURIComponent(username)}`)
  return data.user
}

// Posts que puedes ver de ese usuario → { posts, nextCursor }
export async function getUserPosts(username, { cursor, limit } = {}) {
  const { data } = await api.get(`/users/${encodeURIComponent(username)}/posts`, { params: { cursor, limit } })
  return data
}

// --- Mi cuenta: todas devuelven el usuario actualizado (mismo formato que /auth/me) ---

// changes: { bio?, birthdate? } (null o '' borra el dato)
export async function updateMe(changes) {
  const { data } = await api.patch('/users/me', changes)
  return data.user
}

// isPrivate: boolean
export async function updatePrivacy(isPrivate) {
  const { data } = await api.patch('/users/me/privacy', { is_private: isPrivate })
  return data.user
}

// file: File de un <input type="file">. Se envía como multipart (el navegador pone el boundary).
export async function setAvatar(file) {
  const form = new FormData()
  form.append('avatar', file)
  const { data } = await api.put('/users/me/avatar', form)
  return data.user
}

export async function removeAvatar() {
  const { data } = await api.delete('/users/me/avatar')
  return data.user
}
