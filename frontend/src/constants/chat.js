// Mismos valores que el backend (libs/chat.js). Úsalos siempre desde aquí, nunca escritos a mano.
export const MAX_MESSAGE_LENGTH = 2000
// A partir de cuántos caracteres se muestra el contador en la caja de texto
export const MESSAGE_COUNTER_FROM = 1800

// Eventos de Socket.IO del chat
export const CHAT_EVENTS = Object.freeze({
  MESSAGE_NEW: 'message:new', // { message, conversation_id, client_id }
  MESSAGE_READ: 'message:read', // { conversation_id, reader_id }
  UNREAD_COUNT: 'chat:unread-count', // { unread_count }
  TYPING: 'chat:typing', // yo → servidor: { conversation_id }; servidor → yo: { conversation_id, user_id }
  MESSAGE_DELETED: 'message:deleted', // { conversation_id, message_id } (un administrador lo borró desde un reporte)
})

// "escribiendo...": se emite como máximo cada TYPING_THROTTLE_MS y se oculta tras TYPING_TIMEOUT_MS sin eventos
export const TYPING_THROTTLE_MS = 2000
export const TYPING_TIMEOUT_MS = 3000

// Estados de un mensaje que solo existen en el frontend (envío optimista). Un mensaje confirmado no tiene status.
export const MESSAGE_STATUS = Object.freeze({ SENDING: 'sending', FAILED: 'failed' })

// Tipos de chat que maneja la misma ventana (ChatWindow + useChatMessages)
export const CHAT_KINDS = Object.freeze({
  PRIVATE: 'private', // conversación uno a uno (/chat/:id)
  GROUP: 'group', // chat de un grupo (pestaña "Chat" de /equipos/:id)
})

// Mensajes seguidos de la misma persona con menos de este tiempo entre ellos se agrupan (menos espacio y, en
// el chat de grupo, el nombre solo en el primero y el avatar solo en el último)
export const MESSAGE_GROUP_GAP_MS = 5 * 60 * 1000

export const CHAT_PATH = '/chat'

// Ruta de una conversación. Úsala siempre en lugar de escribir la URL a mano.
export function chatPath(conversationId) {
  return `${CHAT_PATH}/${conversationId}`
}
