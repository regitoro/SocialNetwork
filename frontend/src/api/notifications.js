import api from './axios.js'

// Una función por endpoint de /api/notifications.

// → { notifications: [{ id, type, reference_id, is_read, created_at, preview, actor }], nextCursor }
// preview: texto corto del contenido (notice → título de la noticia; grupos → nombre del grupo), un objeto en
// event ({ title, group, date }) o null
export async function getNotifications({ cursor, limit } = {}) {
  const { data } = await api.get('/notifications', { params: { cursor, limit } })
  return data
}

// → número de notificaciones sin leer
export async function getUnreadCount() {
  const { data } = await api.get('/notifications/unread-count')
  return data.unread_count
}

// → nuevo número de sin leer
export async function markAsRead(id) {
  const { data } = await api.patch(`/notifications/${id}/read`)
  return data.unread_count
}

// → nuevo número de sin leer (0)
export async function markAllAsRead() {
  const { data } = await api.patch('/notifications/read-all')
  return data.unread_count
}
