const chatService = require('../service/chat.service');
const { emitToUser } = require('../libs/socket');
const { CHAT_EVENTS } = require('../libs/chat');

// Manejadores de eventos del chat que llegan POR SOCKET (el equivalente a un controller, pero para
// Socket.IO). libs/socket.js los registra en cada conexión ya autenticada (socket.data.user).
// Por ahora solo "escribiendo..."; los mensajes se envían por la API (POST /chat/conversations/:id/messages).
function registerChatHandlers(socket) {
  const userId = socket.data.user.id;

  // Conversaciones ya validadas por ESTE socket: conversation_id → promesa del id del otro participante
  // (null si no participa). Así no se consulta la base de datos en cada tecla: solo la primera vez.
  // Se guarda la promesa (no el resultado) para que varias teclas seguidas esperen la misma consulta.
  // Vive mientras viva el socket; al desconectarse se pierde sola.
  const otherByConversation = new Map();

  // { conversation_id } → reenvía al otro participante { conversation_id, user_id }
  socket.on(CHAT_EVENTS.TYPING, async (payload) => {
    const conversationId = Number(payload?.conversation_id);
    if (!Number.isInteger(conversationId) || conversationId < 1) return;

    if (!otherByConversation.has(conversationId)) {
      otherByConversation.set(
        conversationId,
        chatService.getOtherParticipantId(userId, conversationId).catch(() => null)
      );
    }
    const otherId = await otherByConversation.get(conversationId);
    if (otherId) {
      emitToUser(otherId, CHAT_EVENTS.TYPING, { conversation_id: conversationId, user_id: userId });
    }
  });
}

module.exports = { registerChatHandlers };
