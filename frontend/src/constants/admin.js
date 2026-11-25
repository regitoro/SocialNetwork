// Mismos valores que el backend (libs/admin.js). Úsalos siempre desde aquí, nunca escritos a mano.

// Eventos de Socket.IO que avisan de cambios en TU cuenta (los maneja SocketContext)
export const ACCOUNT_EVENTS = Object.freeze({
  SUSPENDED: 'account:suspended', // {} → se cierra la sesión (el servidor también corta el socket)
  ROLE_CHANGED: 'account:role-changed', // { role } → se recarga el usuario con /auth/me
})

// Eventos de Socket.IO para los administradores
export const ADMIN_EVENTS = Object.freeze({
  PENDING_USERS: 'users:pending-count', // { pending_count } cuentas esperando aprobación (lo maneja PendingUsersContext)
})

// Filtro ?status= de la lista de usuarios del panel. Una cuenta está en uno solo:
// pending = sin aprobar; active = aprobada y activa; suspended = aprobada y suspendida.
export const USER_STATUS = Object.freeze({
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  PENDING: 'pending',
})

// Opciones del filtro de estado ('' = todos)
export const STATUS_FILTERS = [
  { value: '', label: 'Todos' },
  { value: USER_STATUS.ACTIVE, label: 'Activos' },
  { value: USER_STATUS.SUSPENDED, label: 'Suspendidos' },
  { value: USER_STATUS.PENDING, label: 'Pendientes de aprobación' },
]

// Pestañas del panel (?tab=). ADMIN_PATH + ?tab=usuarios&status=pending lleva a las cuentas por aprobar.
export const ADMIN_PATH = '/admin'
export const ADMIN_TABS = Object.freeze({
  SUMMARY: 'resumen',
  USERS: 'usuarios',
  REPORTS: 'reportes',
  EMAILS: 'correos',
})
export const PENDING_USERS_PATH = `${ADMIN_PATH}?tab=${ADMIN_TABS.USERS}&status=${USER_STATUS.PENDING}`

// Correos simulados por página en la pestaña "Correos simulados" (el backend acepta máximo 50)
export const EMAILS_PAGE_SIZE = 20

// Usuarios por página en la tabla del panel (el backend acepta máximo 50)
export const ADMIN_PAGE_SIZE = 20

// Por qué se cerró la sesión (AuthContext → logout(reason)). La página de login muestra el texto.
export const LOGOUT_REASONS = Object.freeze({
  SUSPENDED: 'suspended',
})

export const LOGOUT_MESSAGES = Object.freeze({
  [LOGOUT_REASONS.SUSPENDED]: 'Tu cuenta fue suspendida. Contacta a la administración.',
})
