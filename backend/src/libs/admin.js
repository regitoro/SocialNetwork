// Constantes del panel de administración. Úsalas siempre desde aquí, nunca escritas a mano
// (el frontend tiene las mismas en src/constants/admin.js).

// Eventos de Socket.IO que avisan al usuario de cambios en su cuenta
const ACCOUNT_EVENTS = Object.freeze({
  SUSPENDED: 'account:suspended', // servidor → usuario: {} (después se desconectan todos sus sockets)
  ROLE_CHANGED: 'account:role-changed', // servidor → usuario: { role }
});

// Acciones que un administrador puede hacer sobre una cuenta (las valida assertCanManageUser)
const ADMIN_ACTIONS = Object.freeze({
  CHANGE_ROLE: 'change_role',
  SUSPEND: 'suspend',
  REACTIVATE: 'reactivate',
});

// Filtro ?status= de la lista de usuarios
const USER_STATUS = Object.freeze({
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
});

module.exports = { ACCOUNT_EVENTS, ADMIN_ACTIONS, USER_STATUS };
