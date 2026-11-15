import api from './axios.js'

// Una función por endpoint de amistades (/api/users/...).
// Las acciones devuelven { user_id, friendship_status, request_id }: el estado REAL después de la acción.

// Mis amigos → { friends: [{ id, username, role, avatar_url, friends_since }], nextCursor }
export async function getFriends({ cursor, limit } = {}) {
  const { data } = await api.get('/users/me/friends', { params: { cursor, limit } })
  return data
}

// Solicitudes pendientes. type: REQUEST_TYPES.RECEIVED | REQUEST_TYPES.SENT
// → { requests: [{ id, user, is_read, created_at }], nextCursor }
// Al pedir las recibidas, el backend las marca como leídas.
export async function getFriendRequests(type, { cursor, limit } = {}) {
  const { data } = await api.get('/users/me/friend-requests', { params: { type, cursor, limit } })
  return data
}

// Número de solicitudes recibidas sin leer (contador del menú)
export async function getUnreadRequestsCount() {
  const { data } = await api.get('/users/me/friend-requests/count')
  return data.count
}

// Envía una solicitud (si esa persona ya te había enviado una, quedan como amigos)
export async function sendFriendRequest(userId) {
  const { data } = await api.post(`/users/${userId}/friend-request`)
  return data
}

export async function acceptFriendRequest(requestId) {
  const { data } = await api.post(`/users/friend-requests/${requestId}/accept`)
  return data
}

// Rechazar (si la recibiste) o cancelar (si la enviaste)
export async function deleteFriendRequest(requestId) {
  const { data } = await api.delete(`/users/friend-requests/${requestId}`)
  return data
}

export async function removeFriend(userId) {
  const { data } = await api.delete(`/users/${userId}/friend`)
  return data
}
