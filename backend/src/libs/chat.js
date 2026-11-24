const { QueryTypes } = require('sequelize');
const sequelize = require('./sequelize');
const { HttpError } = require('./errors');
const { areFriendsSql } = require('./friendship');

// Constantes del chat y la ÚNICA regla de "¿puede escribirle?". Vive en libs (y no en chat.service) porque
// también la usa users.service (can_message del perfil) y así no hay dependencias circulares entre services.
// También tiene lo que comparten el chat privado y el chat de grupo: validar el texto y el client_id, y el
// formato base de un mensaje.

const MAX_MESSAGE_LENGTH = 2000;
const MAX_CLIENT_ID = 100;

// Texto del mensaje: con trim, ni vacío ni de más de MAX_MESSAGE_LENGTH caracteres (lanza 400)
function readMessageContent(value) {
  const content = typeof value === 'string' ? value.trim() : '';
  if (!content) {
    throw new HttpError(400, 'El mensaje no puede estar vacío');
  }
  if (content.length > MAX_MESSAGE_LENGTH) {
    throw new HttpError(400, `El mensaje debe tener máximo ${MAX_MESSAGE_LENGTH} caracteres`);
  }
  return content;
}

// client_id opcional (id temporal del mensaje optimista del frontend): texto corto o nada.
// El servidor no lo guarda: solo lo devuelve y lo reenvía por socket para que el frontend reemplace su
// mensaje optimista por el real sin duplicarlo.
function readClientId(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > MAX_CLIENT_ID) {
    throw new HttpError(400, 'El client_id no es válido');
  }
  return value;
}

// Campos comunes de un mensaje (privado o de grupo). Cada chat agrega los suyos encima.
// senderId: messages.sender_id en el chat privado; group_messages.user_id en el de grupo.
function formatChatMessage(m, senderId) {
  return { id: m.id, sender_id: senderId, content: m.content, created_at: m.createdAt };
}

// Eventos de Socket.IO del chat. Úsalos siempre desde aquí, nunca escritos a mano.
const CHAT_EVENTS = Object.freeze({
  MESSAGE_NEW: 'message:new', // servidor → los dos usuarios: { message, conversation_id, client_id }
  MESSAGE_READ: 'message:read', // servidor → el remitente: { conversation_id, reader_id }
  UNREAD_COUNT: 'chat:unread-count', // servidor → usuario: { unread_count } (conversaciones con no leídos)
  TYPING: 'chat:typing', // cliente → servidor: { conversation_id }; servidor → el otro: { conversation_id, user_id }
  MESSAGE_DELETED: 'message:deleted', // servidor → los dos usuarios: { conversation_id, message_id } (moderación)
});

function toId(value, label) {
  const id = Number(value);
  if (!Number.isInteger(id)) throw new Error(`${label} inválido (${value})`);
  return id;
}

// La regla, como condición SQL (para usarla dentro de otras consultas sin una consulta extra por fila):
// ¿senderId puede escribirle al usuario de receptorColumn?
// - Nunca a sí mismo ni a un usuario suspendido.
// - Sí a sus amigos (solicitud aceptada) y a cuentas públicas.
// - reply: true → dentro de una conversación que YA existe también puede contestar si SU PROPIA cuenta es
//   pública (o sea, si el otro sí podría escribirle a él). Así una cuenta pública puede responderle a una
//   privada que le escribió, pero nadie puede INICIAR un chat con una cuenta privada que no es su amiga.
// - Marketplace: también si la conversación es (o va a ser) para contactar a un vendedor, aunque no sean amigos y
//   la cuenta sea privada. Sigue funcionando aunque después el producto se venda o se borre (ya se inició).
// receptorColumn: referencia SQL escrita en el código (ej. un id numérico o '"Conversation"."receptor_id"').
// viaMarketplace: true, false o una condición SQL escrita en el código (ej. '"Conversation"."from_marketplace"').
function canMessageSql(senderId, receptorColumn, { reply = false, viaMarketplace = false } = {}) {
  const me = toId(senderId, 'canMessageSql: senderId');
  const replyClause = reply
    ? `OR EXISTS (SELECT 1 FROM profiles AS sp WHERE sp.user_id = ${me} AND sp.is_private = false)`
    : '';
  const marketplaceClause = viaMarketplace === true ? 'OR true' : viaMarketplace ? `OR ${viaMarketplace}` : '';
  return `(${receptorColumn} <> ${me} AND EXISTS (
    SELECT 1 FROM users AS ru
    LEFT JOIN profiles AS rp ON rp.user_id = ru.id
    WHERE ru.id = ${receptorColumn} AND ru.is_active = true
      AND (rp.is_private = false OR ${areFriendsSql('ru.id', me)} ${replyClause} ${marketplaceClause})
  ))`;
}

// La misma regla para dos usuarios concretos → Promise<boolean>. Una sola consulta.
// reply: ver canMessageSql (crear una conversación usa false; enviar dentro de una que ya existe, true).
// viaMarketplace (boolean): contactar a un vendedor, o una conversación con from_marketplace.
async function canMessage(userAId, userBId, { reply = false, viaMarketplace = false, transaction } = {}) {
  const other = toId(userBId, 'canMessage: userBId');
  const sql = canMessageSql(userAId, other, { reply, viaMarketplace: Boolean(viaMarketplace) });
  const [row] = await sequelize.query(`SELECT ${sql} AS allowed`, { type: QueryTypes.SELECT, transaction });
  return row.allowed === true;
}

module.exports = {
  MAX_MESSAGE_LENGTH,
  CHAT_EVENTS,
  canMessageSql,
  canMessage,
  readMessageContent,
  readClientId,
  formatChatMessage,
};
