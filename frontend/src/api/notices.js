import api from './axios.js'
import { moderationBody } from './moderation.js'

// Una función por endpoint de /api/notices.
// notice: { id, title, content, priority, author: { id, username, role, avatar_url }, is_edited, created_at, updated_at }

// Del más reciente al más antiguo. priority y q son opcionales (vacíos no se mandan).
// → { notices, nextCursor }
export async function getNotices({ cursor, limit, priority, q } = {}) {
  const { data } = await api.get('/notices', {
    params: { cursor, limit, priority: priority || undefined, q: q || undefined },
  })
  return data
}

// La noticia de prioridad alta más reciente de los últimos días, o null
export async function getHighlighted() {
  const { data } = await api.get('/notices/highlighted')
  return data.notice
}

// → notice (404 si no existe)
export async function getNotice(id) {
  const { data } = await api.get(`/notices/${id}`)
  return data.notice
}

// Solo Administrador y Administrativo. Prioridad alta → notifica a todos los usuarios.
// → notice
export async function createNotice({ title, content, priority }) {
  const { data } = await api.post('/notices', { title, content, priority })
  return data.notice
}

// changes: { title?, content?, priority? } (solo lo que cambió) → notice
export async function updateNotice(id, changes) {
  const { data } = await api.patch(`/notices/${id}`, changes)
  return data.notice
}

// → nada (204)
// moderation (opcional): { reason_category, message } cuando lo borra un moderador que no es el autor
export async function deleteNotice(id, moderation) {
  await api.delete(`/notices/${id}`, moderationBody(moderation))
}
