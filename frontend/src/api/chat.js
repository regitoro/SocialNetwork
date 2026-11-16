import api from './axios.js'

// Una función por endpoint de /api/chat.
// Conversación: { id, other_user: { id, username, role, avatar_url }, last_message, unread_count, can_message, updated_at }
// Mensaje: { id, conversation_id, sender_id, content, is_read, created_at }

// Bandeja (la conversación más reciente primero) → { conversations, nextCursor }
export async function getConversations({ cursor, limit } = {}) {
  const { data } = await api.get('/chat/conversations', { params: { cursor, limit } })
  return data
}

// Abre la conversación con un usuario (la crea si no existe) → conversation
export async function openConversation(userId) {
  const { data } = await api.post('/chat/conversations', { user_id: userId })
  return data.conversation
}

// Una conversación (404 si no participas) → conversation
export async function getConversation(id) {
  const { data } = await api.get(`/chat/conversations/${id}`)
  return data.conversation
}

// Historial hacia atrás: del MÁS NUEVO al más viejo → { messages, nextCursor }
export async function getMessages(conversationId, { cursor, limit } = {}) {
  const { data } = await api.get(`/chat/conversations/${conversationId}/messages`, { params: { cursor, limit } })
  return data
}

// clientId: id temporal del mensaje optimista (vuelve igual en la respuesta y en message:new) → { message, client_id }
export async function sendMessage(conversationId, content, clientId) {
  const { data } = await api.post(`/chat/conversations/${conversationId}/messages`, { content, client_id: clientId })
  return data
}

// Marca como leídos los mensajes del otro → nuevo número de conversaciones sin leer
export async function markAsRead(conversationId) {
  const { data } = await api.patch(`/chat/conversations/${conversationId}/read`)
  return data.unread_count
}

// Conversaciones con mensajes sin leer (contador del menú)
export async function getUnreadCount() {
  const { data } = await api.get('/chat/unread-count')
  return data.unread_count
}
