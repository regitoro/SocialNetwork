const { Op, QueryTypes } = require('sequelize');
const sequelize = require('../libs/sequelize');
const { Conversation, Message, User } = require('../models');
const { HttpError } = require('../libs/errors');
const { ROLES } = require('../libs/roles');
const { emitToUser, runAfterCommit } = require('../libs/socket');
const { CHAT_EVENTS, canMessage, canMessageSql, formatChatMessage } = require('../libs/chat');
const { getImageUrl } = require('../libs/storage');
const { toPrice } = require('../libs/marketplace');
const usersService = require('./users.service');
const moderationService = require('./moderation.service');
const { MODERATION_CONTENT_TYPES } = require('../libs/moderation');

// Chat privado uno a uno. Los mensajes se ENVÍAN por la API (validación, transacción, respuesta con el
// mensaje real) y llegan en tiempo real por Socket.IO (message:new). "Escribiendo..." va solo por socket
// (controller/chat.socket.js).

const CANT_MESSAGE = 'Ya no puedes enviar mensajes a este usuario';
const DEFAULT_CONVERSATIONS_PAGE = 20;
const MAX_CONVERSATIONS_PAGE = 50;
const DEFAULT_MESSAGES_PAGE = 30;
const MAX_MESSAGES_PAGE = 50;

const pageSize = (limit, def, max) => Math.min(limit || def, max);

// Se pide un registro de más para saber si hay otra página sin hacer un COUNT
function paginate(rows, limit) {
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return { page, nextCursor: hasMore ? page[page.length - 1].id : null };
}

// Filtro: conversaciones donde participa userId
const participantWhere = (userId) => ({ [Op.or]: [{ sender_id: userId }, { receptor_id: userId }] });

// El id del otro participante
const otherIdOf = (conversation, userId) =>
  conversation.sender_id === userId ? conversation.receptor_id : conversation.sender_id;

// --- Formatos de respuesta (únicos) ---

function formatMessage(m) {
  return { ...formatChatMessage(m, m.sender_id), conversation_id: m.conversation_id, is_read: m.is_read };
}

// Producto del Marketplace desde el que se contactó (JSON de la subconsulta de conversationQuery), o null
function formatMarketplacePost(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    price: toPrice(row.price),
    image_url: row.image_path ? getImageUrl(row.image_path) : null,
    is_available: row.is_available,
  };
}

// Conversación cargada con conversationQuery (otro usuario y datos calculados en la misma consulta)
function formatConversation(c, userId) {
  const last = c.get('last_message'); // JSON de la subconsulta, o null si no hay mensajes
  return {
    id: c.id,
    other_user: usersService.formatUserSummary(c.sender_id === userId ? c.receptor : c.sender),
    last_message: last
      ? { content: last.content, sender_id: last.sender_id, created_at: new Date(last.created_at) }
      : null,
    unread_count: c.get('unread_count'),
    can_message: c.get('can_message'),
    marketplace_post: formatMarketplacePost(c.get('marketplace_post')),
    updated_at: c.updatedAt,
  };
}

// --- Consulta de conversaciones (bandeja y una sola) ---
// Todo en UNA consulta: los dos usuarios (con rol y avatar) por join, y el último mensaje, los no leídos y
// can_message por subconsultas. Así no hay una consulta extra por conversación (N+1).
// "Conversation" es el alias que Sequelize le da a la tabla conversations en el SQL generado.
function conversationQuery(userId) {
  const me = sequelize.escape(userId);
  const otherId = `(CASE WHEN "Conversation"."sender_id" = ${me} THEN "Conversation"."receptor_id" ELSE "Conversation"."sender_id" END)`;
  const userInclude = (as) => ({ model: User, as, attributes: ['id', 'username', 'full_name'], include: usersService.userIncludes() });

  return {
    attributes: {
      include: [
        [
          sequelize.literal(`(
            SELECT json_build_object('content', m.content, 'sender_id', m.sender_id, 'created_at', m.created_at)
            FROM messages AS m WHERE m.conversation_id = "Conversation"."id"
            ORDER BY m.id DESC LIMIT 1
          )`),
          'last_message',
        ],
        [
          sequelize.literal(`(
            SELECT COUNT(*)::int FROM messages AS m
            WHERE m.conversation_id = "Conversation"."id" AND m.sender_id <> ${me} AND m.is_read = false
          )`),
          'unread_count',
        ],
        // reply: true → dentro de una conversación existente también se puede contestar (ver libs/chat.js)
        // from_marketplace: la conversación se inició para contactar a un vendedor (ver libs/chat.js)
        [
          sequelize.literal(
            canMessageSql(userId, otherId, { reply: true, viaMarketplace: '"Conversation"."from_marketplace"' })
          ),
          'can_message',
        ],
        // Producto desde el que se contactó, con su primera imagen (null si no hay o se borró)
        [
          sequelize.literal(`(
            SELECT json_build_object(
              'id', mp.id, 'title', mp.title, 'price', mp.price, 'is_available', mp.is_available,
              'image_path', (
                SELECT i.image_path FROM marketplace_images AS mi JOIN images AS i ON i.id = mi.image_id
                WHERE mi.marketplace_post_id = mp.id ORDER BY mi.id ASC LIMIT 1
              )
            )
            FROM marketplace_posts AS mp WHERE mp.id = "Conversation"."marketplace_post_id"
          )`),
          'marketplace_post',
        ],
      ],
    },
    include: [userInclude('sender'), userInclude('receptor')],
    subQuery: false,
  };
}

// Una conversación de userId, ya formateada, o 404
async function findFormattedConversation(userId, conversationId) {
  const conversation = await Conversation.findOne({
    where: { id: conversationId, ...participantWhere(userId) },
    ...conversationQuery(userId),
  });
  if (!conversation) throw new HttpError(404, 'Conversación no encontrada');
  return formatConversation(conversation, userId);
}

// Fila de la conversación si userId participa; si no, 404 (no se revela si existe)
async function findParticipantConversation(userId, conversationId, transaction) {
  const conversation = await Conversation.findOne({
    where: { id: conversationId, ...participantWhere(userId) },
    transaction,
  });
  if (!conversation) throw new HttpError(404, 'Conversación no encontrada');
  return conversation;
}

// Bandeja de userId: de la conversación con el mensaje más reciente a la más vieja.
// No muestra conversaciones vacías (se crearon pero nadie escribió).
// Cursor: id de la última conversación recibida; se siguen las que van DESPUÉS de ella en el orden
// (updated_at, id) descendente.
async function getConversations(userId, { cursor, limit } = {}) {
  const size = pageSize(limit, DEFAULT_CONVERSATIONS_PAGE, MAX_CONVERSATIONS_PAGE);
  const conditions = [
    participantWhere(userId),
    sequelize.literal('EXISTS (SELECT 1 FROM messages AS m WHERE m.conversation_id = "Conversation"."id")'),
  ];
  if (cursor) {
    conditions.push(
      sequelize.literal(
        `("Conversation"."updated_at", "Conversation"."id") < (SELECT c.updated_at, c.id FROM conversations AS c WHERE c.id = ${sequelize.escape(cursor)})`
      )
    );
  }

  const rows = await Conversation.findAll({
    where: { [Op.and]: conditions },
    ...conversationQuery(userId),
    order: [
      ['updatedAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: size + 1,
  });
  const { page, nextCursor } = paginate(rows, size);
  return { conversations: page.map((c) => formatConversation(c, userId)), nextCursor };
}

// Una conversación (para abrirla directo por URL) → la misma forma que en la bandeja
function getConversation(userId, conversationId) {
  return findFormattedConversation(userId, conversationId);
}

// La conversación entre userId y otherUserId (en cualquier sentido). Si no existe, la crea, pero solo si
// userId puede escribirle (canMessage). Si ya existe se devuelve aunque ya no se pueda escribir: el
// historial se puede leer. → { conversation, created }
// marketplacePostId: contactar al vendedor de ese producto (marketplace.service ya revisó que está disponible y
// que el vendedor está activo). Se permite aunque no sean amigos: la conversación queda con from_marketplace y,
// si ya existía sin producto, se le asigna este.
async function getOrCreateConversation(userId, otherUserId, { marketplacePostId = null } = {}) {
  if (userId === otherUserId) {
    throw new HttpError(400, 'No puedes iniciar una conversación contigo mismo');
  }

  const { id, created } = await sequelize.transaction(async (transaction) => {
    // Bloqueo por pareja (se libera al terminar la transacción): si A y B abren el chat al mismo tiempo, la
    // segunda petición espera a la primera y ya encuentra su fila. Así nunca existen (A, B) y (B, A) a la vez.
    // (Comparte las llaves con las solicitudes de amistad de la misma pareja; como mucho, una espera a la otra.)
    await sequelize.query('SELECT pg_advisory_xact_lock(:low, :high)', {
      replacements: { low: Math.min(userId, otherUserId), high: Math.max(userId, otherUserId) },
      transaction,
    });

    const existing = await Conversation.findOne({
      where: {
        [Op.or]: [
          { sender_id: userId, receptor_id: otherUserId },
          { sender_id: otherUserId, receptor_id: userId },
        ],
      },
      transaction,
    });
    if (existing) {
      if (marketplacePostId) {
        await existing.update(
          { from_marketplace: true, marketplace_post_id: existing.marketplace_post_id ?? marketplacePostId },
          { transaction }
        );
      }
      return { id: existing.id, created: false };
    }

    const other = await User.findOne({
      where: { id: otherUserId, is_active: true, is_approved: true },
      attributes: ['id'],
      transaction,
    });
    if (!other) throw new HttpError(404, 'Usuario no encontrado');
    if (!(await canMessage(userId, otherUserId, { viaMarketplace: Boolean(marketplacePostId), transaction }))) {
      throw new HttpError(403, 'No puedes enviar mensajes a este usuario');
    }
    const conversation = await Conversation.create(
      {
        sender_id: userId,
        receptor_id: otherUserId,
        marketplace_post_id: marketplacePostId,
        from_marketplace: Boolean(marketplacePostId),
      },
      { transaction }
    );
    return { id: conversation.id, created: true };
  });

  return { conversation: await findFormattedConversation(userId, id), created };
}

// --- Mensajes ---

// Historial hacia ATRÁS: del más nuevo al más viejo (id < cursor). El frontend los invierte para mostrarlos.
async function getMessages(userId, conversationId, { cursor, limit } = {}) {
  await findParticipantConversation(userId, conversationId);

  const size = pageSize(limit, DEFAULT_MESSAGES_PAGE, MAX_MESSAGES_PAGE);
  const where = { conversation_id: conversationId };
  if (cursor) where.id = { [Op.lt]: cursor };

  const rows = await Message.findAll({ where, order: [['id', 'DESC']], limit: size + 1 });
  const { page, nextCursor } = paginate(rows, size);
  return { messages: page.map(formatMessage), nextCursor };
}

// Conversaciones de userId con al menos un mensaje sin leer del otro (contador del menú)
async function getUnreadCount(userId) {
  const [row] = await sequelize.query(
    `SELECT COUNT(DISTINCT m.conversation_id)::int AS count
     FROM messages AS m
     JOIN conversations AS c ON c.id = m.conversation_id
     WHERE (c.sender_id = :userId OR c.receptor_id = :userId)
       AND m.sender_id <> :userId AND m.is_read = false`,
    { replacements: { userId }, type: QueryTypes.SELECT }
  );
  return row.count;
}

// Emite a userId su contador de conversaciones no leídas (todas sus pestañas)
async function emitUnreadCount(userId) {
  const unread_count = await getUnreadCount(userId);
  emitToUser(userId, CHAT_EVENTS.UNREAD_COUNT, { unread_count });
  return unread_count;
}

// content ya viene validado por el controller (con trim, 1 a MAX_MESSAGE_LENGTH caracteres).
// clientId: id temporal del mensaje optimista del frontend; solo se reenvía, no se guarda.
// → { message, client_id }
async function sendMessage(userId, conversationId, content, clientId = null) {
  let receptorId;
  const message = await sequelize.transaction(async (transaction) => {
    const conversation = await findParticipantConversation(userId, conversationId, transaction);
    receptorId = otherIdOf(conversation, userId);
    // Se revisa en CADA mensaje: si dejaron de ser amigos (o se suspendió la cuenta), ya no se puede
    const viaMarketplace = conversation.from_marketplace; // se inició para contactar a un vendedor
    if (!(await canMessage(userId, receptorId, { reply: true, viaMarketplace, transaction }))) {
      throw new HttpError(403, CANT_MESSAGE);
    }

    const created = await Message.create({ conversation_id: conversationId, sender_id: userId, content }, { transaction });
    // updated_at de la conversación = hora del último mensaje (ordena la bandeja)
    await sequelize.query('UPDATE conversations SET updated_at = :date WHERE id = :id', {
      replacements: { date: created.createdAt, id: conversationId },
      transaction,
    });

    runAfterCommit(transaction, async () => {
      const payload = { message: formatMessage(created), conversation_id: conversationId, client_id: clientId };
      // A los DOS: las otras pestañas del remitente también deben ver su mensaje
      emitToUser(receptorId, CHAT_EVENTS.MESSAGE_NEW, payload);
      emitToUser(userId, CHAT_EVENTS.MESSAGE_NEW, payload);
      await emitUnreadCount(receptorId);
    });
    return created;
  });

  return { message: formatMessage(message), client_id: clientId };
}

// Marca como leídos los mensajes DEL OTRO en esta conversación. Avisa al otro (message:read → "Visto")
// solo si había algo sin leer, y a userId su nuevo contador (para sus otras pestañas). → { unread_count }
async function markConversationAsRead(userId, conversationId) {
  const conversation = await findParticipantConversation(userId, conversationId);
  const otherId = otherIdOf(conversation, userId);

  const [updated] = await Message.update(
    { is_read: true },
    { where: { conversation_id: conversationId, sender_id: otherId, is_read: false } }
  );
  if (updated > 0) {
    emitToUser(otherId, CHAT_EVENTS.MESSAGE_READ, { conversation_id: conversationId, reader_id: userId });
  }
  return { unread_count: await emitUnreadCount(userId) };
}

// Un mensaje si userId participa en su conversación; si no (o no existe), 404. Incluye la conversación.
// La usa reports.service: solo se puede reportar un mensaje de una conversación propia.
async function findParticipantMessage(userId, messageId) {
  const message = await Message.findByPk(messageId, {
    include: [{ model: Conversation, as: 'conversation', where: participantWhere(userId), required: true }],
  });
  if (!message) throw new HttpError(404, 'Mensaje no encontrado');
  return message;
}

// Borra un mensaje (moderación: solo un Administrador, desde los reportes). Avisa a los dos participantes
// (message:deleted) y, si el receptor no lo había leído, le manda su nuevo contador de no leídos.
// moderation: { reasonCategory, message, reportId } (obligatorio el motivo: el remitente recibe content_removed)
async function deleteMessage(user, messageId, moderation = {}) {
  if (user.role !== ROLES.ADMINISTRADOR) {
    throw new HttpError(403, 'No tienes permiso para eliminar este mensaje');
  }
  const message = await Message.findByPk(messageId, {
    include: [{ model: Conversation, as: 'conversation', attributes: ['sender_id', 'receptor_id'] }],
  });
  if (!message) throw new HttpError(404, 'Mensaje no encontrado');

  const { conversation_id, sender_id, is_read } = message;
  const receptorId = otherIdOf(message.conversation, sender_id);
  await sequelize.transaction(async (transaction) => {
    await moderationService.recordContentRemoval(
      user,
      { authorId: sender_id, contentType: MODERATION_CONTENT_TYPES.MESSAGE, snapshot: message.content },
      moderation,
      { transaction }
    );
    await message.destroy({ transaction });
  });

  const payload = { conversation_id, message_id: message.id };
  emitToUser(sender_id, CHAT_EVENTS.MESSAGE_DELETED, payload);
  emitToUser(receptorId, CHAT_EVENTS.MESSAGE_DELETED, payload);
  if (!is_read) {
    emitUnreadCount(receptorId).catch((error) => console.error('No se pudo emitir el contador del chat:', error));
  }
}

// Para "escribiendo...": id del otro participante si userId participa en la conversación; si no, null.
// (La usa controller/chat.socket.js una sola vez por conversación y socket.)
async function getOtherParticipantId(userId, conversationId) {
  const conversation = await Conversation.findOne({
    where: { id: conversationId, ...participantWhere(userId) },
    attributes: ['sender_id', 'receptor_id'],
  });
  return conversation ? otherIdOf(conversation, userId) : null;
}

module.exports = {
  formatMessage,
  getConversations,
  getConversation,
  getOrCreateConversation,
  getMessages,
  sendMessage,
  markConversationAsRead,
  getUnreadCount,
  getOtherParticipantId,
  findParticipantMessage,
  deleteMessage,
};
