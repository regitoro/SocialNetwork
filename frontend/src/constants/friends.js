// Mismos valores que el backend (backend/src/libs/friendship.js). Úsalos siempre desde aquí.

// friendship_status: tu relación con otro usuario
export const FRIENDSHIP = Object.freeze({
  SELF: 'self',
  NONE: 'none',
  PENDING_SENT: 'pending_sent', // tú le enviaste la solicitud
  PENDING_RECEIVED: 'pending_received', // te la envió a ti
  FRIENDS: 'friends',
})

// ?type= de GET /users/me/friend-requests
export const REQUEST_TYPES = Object.freeze({
  RECEIVED: 'received',
  SENT: 'sent',
})
