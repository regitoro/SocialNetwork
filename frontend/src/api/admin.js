import api from './axios.js'

// Una función por endpoint de /api/admin (solo Administrador; cualquier otro rol recibe 403).

// → { users: { total, active, suspended, new_last_7_days, by_role: [{ role, total, active }] },
//     posts: { total, last_7_days }, messages: { total } }
export async function getStats() {
  const { data } = await api.get('/admin/stats')
  return data
}

// filters: { q?, role?, status?: 'active' | 'suspended', page?, limit? } (los vacíos no se envían)
// → { users: [{ id, username, email, role, is_active, avatar_url, created_at, posts_count }], total, page, total_pages }
export async function getUsers(filters = {}, { signal } = {}) {
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== '' && value != null))
  const { data } = await api.get('/admin/users', { params, signal })
  return data
}

// role: nombre del rol (ROLES.*) → usuario actualizado (mismo formato que en getUsers)
export async function changeUserRole(userId, role) {
  const { data } = await api.patch(`/admin/users/${userId}/role`, { role })
  return data.user
}

// isActive: false = suspender, true = reactivar → usuario actualizado
export async function setUserStatus(userId, isActive) {
  const { data } = await api.patch(`/admin/users/${userId}/status`, { is_active: isActive })
  return data.user
}
