import api from './axios.js'

// Una función por endpoint de /api/admin (solo Administrador; cualquier otro rol recibe 403).

// → { users: { total, active, suspended, new_last_7_days, by_role: [{ role, total, active }] },
//     posts: { total, last_7_days }, messages: { total }, pending_reports }
export async function getStats() {
  const { data } = await api.get('/admin/stats')
  return data
}

// Quita los filtros vacíos para no mandarlos en la URL
const cleanParams = (filters) =>
  Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== '' && value != null))

// filters: { q?, role?, status?: 'active' | 'suspended', page?, limit? } (los vacíos no se envían)
// → { users: [{ id, username, email, role, is_active, avatar_url, created_at, posts_count }], total, page, total_pages }
export async function getUsers(filters = {}, { signal } = {}) {
  const { data } = await api.get('/admin/users', { params: cleanParams(filters), signal })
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

// --- Reportes ---

// filters: { status? (pending por defecto), type?, category?, page?, limit? }
// → { reports: [{ id, target_type, target_id, category, details, target_snapshot, status, created_at, reporter,
//     reported_user, reviewed_by, reviewed_at, same_target_count, target_exists, target_link }], total, page, total_pages }
export async function getReports(filters = {}, { signal } = {}) {
  const { data } = await api.get('/admin/reports', { params: cleanParams(filters), signal })
  return data
}

// → número de reportes pendientes
export async function getPendingReportsCount() {
  const { data } = await api.get('/admin/reports/pending-count')
  return data.pending_count
}

// action: REPORT_ACTIONS.* Resuelve también los demás pendientes del mismo contenido.
// → { report, resolved_count, pending_count }
export async function resolveReport(reportId, action) {
  const { data } = await api.patch(`/admin/reports/${reportId}`, { action })
  return data
}
