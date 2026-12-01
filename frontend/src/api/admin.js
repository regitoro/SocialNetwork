import api from './axios.js'

// Una función por endpoint de /api/admin (solo Administrador; cualquier otro rol recibe 403).

// → { users: { total, active, suspended, pending_approval, new_last_7_days, by_role: [{ role, total, active }] },
//     posts: { total, last_7_days }, messages: { total }, pending_reports }
export async function getStats() {
  const { data } = await api.get('/admin/stats')
  return data
}

// Quita los filtros vacíos para no mandarlos en la URL
const cleanParams = (filters) =>
  Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== '' && value != null))

// filters: { q?, role?, status?: 'active' | 'suspended' | 'pending', page?, limit? } (los vacíos no se envían)
// → { users: [{ id, username, email, role, is_active, is_approved, must_change_password, avatar_url, created_at,
//     posts_count }], total, page, total_pages }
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

// --- Aprobación de cuentas y contraseñas temporales ---

// → número de cuentas esperando aprobación
export async function getPendingUsersCount() {
  const { data } = await api.get('/admin/users/pending-count')
  return data.pending_count
}

// → usuario aprobado (el backend le manda el correo simulado "Tu cuenta fue aprobada")
export async function approveUser(userId) {
  const { data } = await api.patch(`/admin/users/${userId}/approve`)
  return data.user
}

// Borra una cuenta que nunca fue aprobada (204)
export async function rejectUser(userId) {
  await api.delete(`/admin/users/${userId}/reject`)
}

// data: { username, email, role } → { user, temp_password } (la contraseña llega UNA sola vez)
export async function createUser(data) {
  const { data: response } = await api.post('/admin/users', data)
  return response
}

// → { user, temp_password } (nueva contraseña temporal; se cierran todas sus sesiones)
// Corrige el nombre completo (errores de escritura) → user (formato del panel)
export async function renameUser(userId, fullName) {
  const { data } = await api.patch(`/admin/users/${userId}/name`, { full_name: fullName })
  return data.user
}

export async function resetUserPassword(userId) {
  const { data } = await api.post(`/admin/users/${userId}/reset-password`)
  return data
}

// --- Correos simulados (la plataforma no envía correos reales) ---

// filters: { q?, page?, limit? } → { emails: [{ id, user_id, to_email, subject, created_at }], total, page, total_pages }
export async function getEmails(filters = {}, { signal } = {}) {
  const { data } = await api.get('/admin/emails', { params: cleanParams(filters), signal })
  return data
}

// → { id, user_id, to_email, subject, created_at, body_text, body_html }
export async function getEmail(id) {
  const { data } = await api.get(`/admin/emails/${id}`)
  return data.email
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

// Vista de moderación: el contenido ACTUAL del reporte, aunque la visibilidad normal no deje verlo (solo lectura).
// → { exists: true, target_type, can_interact: false, post? | comment? + post? | product? | comment? + product? |
//     user? | message? } o { exists: false, target_type, target_snapshot } si ya se borró
export async function getReportContent(reportId, { signal } = {}) {
  const { data } = await api.get(`/admin/reports/${reportId}/content`, { signal })
  return data
}

// action: REPORT_ACTIONS.* Resuelve también los demás pendientes del mismo contenido.
// → { report, resolved_count, pending_count }
// extra (warn y delete_content): { reason_category, message?, also_warn? }
export async function resolveReport(reportId, action, extra = {}) {
  const { data } = await api.patch(`/admin/reports/${reportId}`, { action, ...extra })
  return data
}

// Historial de avisos de moderación de un usuario → [action] (con moderator y report_id; nunca quién reportó)
export async function getUserModeration(userId) {
  const { data } = await api.get(`/admin/users/${userId}/moderation`)
  return data.actions
}
