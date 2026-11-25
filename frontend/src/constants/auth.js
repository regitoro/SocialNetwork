// Rutas y textos de las cuentas (registro pendiente, recuperar y cambiar contraseña).
// Úsalos desde aquí, nunca escritos a mano.

export const LOGIN_PATH = '/login'
export const RECOVER_PATH = '/recuperar'
// Pantalla obligatoria (sin el layout) para quien tiene una contraseña temporal
export const CHANGE_PASSWORD_PATH = '/cambiar-contrasena'

// Enlace del correo de recuperación: /recuperar/:token
export const resetPasswordPath = (token) => `${RECOVER_PATH}/${token}`

// Mismo texto que responde el backend (no revela si el correo está registrado)
export const FORGOT_PASSWORD_MESSAGE = 'Si el correo está registrado, te enviamos un enlace para recuperar tu contraseña'
