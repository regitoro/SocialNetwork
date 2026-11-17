// Mismos valores que el backend (libs/admin.js). Úsalos siempre desde aquí, nunca escritos a mano.

// Eventos de Socket.IO que avisan de cambios en TU cuenta (los maneja SocketContext)
export const ACCOUNT_EVENTS = Object.freeze({
  SUSPENDED: 'account:suspended', // {} → se cierra la sesión (el servidor también corta el socket)
  ROLE_CHANGED: 'account:role-changed', // { role } → se recarga el usuario con /auth/me
})

// Filtro ?status= de la lista de usuarios del panel
export const USER_STATUS = Object.freeze({
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
})

// Opciones del filtro de estado ('' = todos)
export const STATUS_FILTERS = [
  { value: '', label: 'Todos' },
  { value: USER_STATUS.ACTIVE, label: 'Activos' },
  { value: USER_STATUS.SUSPENDED, label: 'Suspendidos' },
]

// Usuarios por página en la tabla del panel (el backend acepta máximo 50)
export const ADMIN_PAGE_SIZE = 20

// Por qué se cerró la sesión (AuthContext → logout(reason)). La página de login muestra el texto.
export const LOGOUT_REASONS = Object.freeze({
  SUSPENDED: 'suspended',
})

export const LOGOUT_MESSAGES = Object.freeze({
  [LOGOUT_REASONS.SUSPENDED]: 'Tu cuenta fue suspendida. Contacta a la administración.',
})
