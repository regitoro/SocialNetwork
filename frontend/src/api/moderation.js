import api from './axios.js'

// Avisos de moderación del usuario con sesión (GET/PATCH /users/me/moderation).
// action: { id, type, content_type, content_snapshot, images: [{ id, url }], reason_category, message, acknowledged_at, created_at }
// (nunca trae quién reportó ni quién moderó).

// Todos mis avisos, del más reciente al más antiguo → [action]
export async function getMyActions() {
  const { data } = await api.get('/users/me/moderation')
  return data.actions
}

// Los que no he confirmado, del más antiguo al más nuevo (se muestran uno tras otro) → [action]
export async function getPendingActions() {
  const { data } = await api.get('/users/me/moderation/pending')
  return data.actions
}

// "Entendido" → action (con acknowledged_at)
export async function acknowledge(id) {
  const { data } = await api.patch(`/users/me/moderation/${id}/acknowledge`)
  return data.action
}

// Body de un borrado: { reason_category, message } si lo borra un moderador; si no, sin body.
// moderation: lo que devuelve ModerationDialog (o undefined).
export const moderationBody = (moderation) => (moderation ? { data: moderation } : undefined)
