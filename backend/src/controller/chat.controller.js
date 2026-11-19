const chatService = require('../service/chat.service');
const { asyncHandler } = require('../libs/errors');
const { readPositiveInt, readPagination } = require('../libs/validators');
// Validación del texto y del client_id compartida con el chat de grupo
const { readMessageContent, readClientId } = require('../libs/chat');

const readConversationId = (req) => readPositiveInt(req.params.id, 'El id de la conversación');

// GET /chat/conversations?cursor=&limit= → { conversations, nextCursor }
const getConversations = asyncHandler(async (req, res) => {
  res.json(await chatService.getConversations(req.user.id, readPagination(req.query)));
});

// POST /chat/conversations { user_id } → 201 si se creó, 200 si ya existía. { conversation }
const getOrCreateConversation = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const otherId = readPositiveInt(body.user_id, 'El id del usuario');
  const { conversation, created } = await chatService.getOrCreateConversation(req.user.id, otherId);
  res.status(created ? 201 : 200).json({ conversation });
});

// GET /chat/conversations/:id → { conversation }
const getConversation = asyncHandler(async (req, res) => {
  res.json({ conversation: await chatService.getConversation(req.user.id, readConversationId(req)) });
});

// GET /chat/conversations/:id/messages?cursor=&limit= → { messages, nextCursor } (del más nuevo al más viejo)
const getMessages = asyncHandler(async (req, res) => {
  res.json(await chatService.getMessages(req.user.id, readConversationId(req), readPagination(req.query)));
});

// POST /chat/conversations/:id/messages { content, client_id } → 201 { message, client_id }
const sendMessage = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const result = await chatService.sendMessage(
    req.user.id,
    readConversationId(req),
    readMessageContent(body.content),
    readClientId(body.client_id)
  );
  res.status(201).json(result);
});

// PATCH /chat/conversations/:id/read → { unread_count }
const markAsRead = asyncHandler(async (req, res) => {
  res.json(await chatService.markConversationAsRead(req.user.id, readConversationId(req)));
});

// GET /chat/unread-count → { unread_count } (conversaciones con mensajes sin leer)
const getUnreadCount = asyncHandler(async (req, res) => {
  res.json({ unread_count: await chatService.getUnreadCount(req.user.id) });
});

module.exports = {
  getConversations,
  getOrCreateConversation,
  getConversation,
  getMessages,
  sendMessage,
  markAsRead,
  getUnreadCount,
};
