// Constantes del panel de administración. Úsalas siempre desde aquí, nunca escritas a mano
// (el frontend tiene las mismas en src/constants/admin.js).

// Eventos de Socket.IO que avisan al usuario de cambios en su cuenta
const ACCOUNT_EVENTS = Object.freeze({
  SUSPENDED: 'account:suspended', // servidor → usuario: {} (después se desconectan todos sus sockets)
  ROLE_CHANGED: 'account:role-changed', // servidor → usuario: { role }
});

// Eventos de Socket.IO para los administradores activos
const ADMIN_EVENTS = Object.freeze({
  PENDING_USERS: 'users:pending-count', // servidor → administradores: { pending_count } (cuentas por aprobar)
});

// Acciones que un administrador puede hacer sobre una cuenta (las valida assertCanManageUser)
const ADMIN_ACTIONS = Object.freeze({
  CHANGE_ROLE: 'change_role',
  SUSPEND: 'suspend',
  REACTIVATE: 'reactivate',
  RESET_PASSWORD: 'reset_password',
  RENAME: 'rename', // corregir el nombre completo
});

// Filtro ?status= de la lista de usuarios. Una cuenta está en UNO solo:
// pending = sin aprobar; active = aprobada y activa; suspended = aprobada y suspendida.
const USER_STATUS = Object.freeze({
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  PENDING: 'pending',
});

// Bandeja de correos simulados (GET /admin/emails)
const EMAILS_PAGE_SIZE = 20;
const MAX_EMAILS_PAGE_SIZE = 50;

module.exports = { ACCOUNT_EVENTS, ADMIN_EVENTS, ADMIN_ACTIONS, USER_STATUS, EMAILS_PAGE_SIZE, MAX_EMAILS_PAGE_SIZE };
