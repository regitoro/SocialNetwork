import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as authApi from '../api/auth.js'
import { TOKEN_KEY } from '../api/axios.js'

const AuthContext = createContext(null)

// Guarda quién está conectado y lo comparte con toda la app.
export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY))
  const [user, setUser] = useState(null)
  // Si al abrir la app ya hay token, empezamos "cargando" hasta saber quién es el usuario
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)))

  // Motivo del último cierre de sesión forzado (ej. LOGOUT_REASONS.SUSPENDED): /login muestra el aviso
  const [logoutReason, setLogoutReason] = useState(null)

  // reason (opcional): por qué se cierra la sesión. Solo se acepta un texto (así onClick={logout} no guarda el evento).
  const logout = useCallback((reason) => {
    localStorage.removeItem(TOKEN_KEY)
    setToken(null)
    setUser(null)
    setLogoutReason(typeof reason === 'string' ? reason : null)
  }, [])

  // Al iniciar (o recargar la página): si hay token, pedimos el usuario a /auth/me.
  // Si falla (token expirado, usuario suspendido, servidor caído...), se cierra la sesión.
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return

    let cancelled = false // evita actualizar el estado si el componente se desmontó
    authApi
      .getMe()
      .then(({ user }) => {
        if (!cancelled) setUser(user)
      })
      .catch(() => {
        if (!cancelled) logout()
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [logout])

  const login = useCallback(async (email, password) => {
    const data = await authApi.login(email, password)
    localStorage.setItem(TOKEN_KEY, data.token)
    setToken(data.token)
    setUser(data.user)
    setLogoutReason(null)
    return data.user
  }, [])

  // El backend crea la cuenta PENDIENTE de aprobación y no devuelve token: no se inicia sesión
  // (la página de registro muestra "¡Cuenta creada!")
  const register = useCallback((data) => authApi.register(data), [])

  // Cambiar la contraseña (también la temporal). El backend devuelve un token NUEVO (el anterior deja de servir):
  // se guarda en lugar del viejo y SocketContext se reconecta con él.
  const changePassword = useCallback(async (currentPassword, newPassword) => {
    const data = await authApi.changePassword(currentPassword, newPassword)
    localStorage.setItem(TOKEN_KEY, data.token)
    setToken(data.token)
    setUser(data.user)
    return data.user
  }, [])

  // Reemplaza el usuario de la sesión con la versión que devolvió el backend
  // (por ejemplo, después de cambiar la privacidad de la cuenta)
  const updateUser = useCallback((updated) => setUser(updated), [])

  // Vuelve a pedir el usuario a /auth/me (ej. un administrador te cambió el rol). El menú, los niveles de
  // publicación y ProtectedRoute dependen de user.role, así que se actualizan solos.
  const refreshUser = useCallback(async () => {
    const { user: fresh } = await authApi.getMe()
    setUser(fresh)
    return fresh
  }, [])

  const value = useMemo(
    () => ({ user, token, loading, logoutReason, login, register, changePassword, logout, updateUser, refreshUser }),
    [user, token, loading, logoutReason, login, register, changePassword, logout, updateUser, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// Hook para usar la sesión en cualquier componente: const { user, logout } = useAuth()
// (Se exporta junto al Provider a propósito; el aviso solo afecta al recargado en caliente)
// oxlint-disable-next-line react/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  }
  return context
}
