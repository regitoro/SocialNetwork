// Constantes y la ÚNICA regla de "¿son amigos?". La usan posts.service (visibilidad) y users.service (perfil,
// lista de amigos). No requiere ningún otro módulo para evitar dependencias circulares (el modelo la importa).

// Valores de friends.status (enum de la BD). Úsalos siempre desde aquí, nunca escritos a mano.
// REJECTED existe en el enum pero no se usa: rechazar BORRA la fila para que se pueda volver a intentar.
const FRIEND_STATUS = Object.freeze({
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
});

// Relación entre quien consulta y otro usuario (campo friendship_status de las respuestas)
const FRIENDSHIP = Object.freeze({
  SELF: 'self',
  NONE: 'none',
  PENDING_SENT: 'pending_sent', // yo le envié la solicitud
  PENDING_RECEIVED: 'pending_received', // él/ella me la envió a mí
  FRIENDS: 'friends',
});

// Subconsulta EXISTS: ¿el usuario de la columna `column` y userId son amigos (solicitud aceptada)?
// - column: referencia SQL escrita en el código, ej. '"Post"."user_id"' (nunca datos del usuario).
// - userId: id numérico; se valida para que no se pueda inyectar SQL.
// Se usa dentro de la misma consulta (feed, perfil, listas), así no hay una consulta extra por fila.
// Como hay una sola fila por pareja, se busca en los dos sentidos (A→B o B→A).
function areFriendsSql(column, userId) {
  const id = Number(userId);
  if (!Number.isInteger(id)) {
    throw new Error(`areFriendsSql: userId inválido (${userId})`);
  }
  return `EXISTS (
    SELECT 1 FROM friends AS f
    WHERE f.status = '${FRIEND_STATUS.ACCEPTED}'
      AND ((f.sender_id = ${column} AND f.receptor_id = ${id})
        OR (f.receptor_id = ${column} AND f.sender_id = ${id}))
  )`;
}

module.exports = { FRIEND_STATUS, FRIENDSHIP, areFriendsSql };
