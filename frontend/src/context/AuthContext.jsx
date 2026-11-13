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

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    setToken(null)
    setUser(null)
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
    return data.user
  }, [])

  // El backend registra pero no devuelve token, así que iniciamos sesión justo después
  const register = useCallback(
    async (data) => {
      await authApi.register(data)
      return login(data.email, data.password)
    },
    [login],
  )

  // Reemplaza el usuario de la sesión con la versión que devolvió el backend
  // (por ejemplo, después de cambiar la privacidad de la cuenta)
  const updateUser = useCallback((updated) => setUser(updated), [])

  const value = useMemo(
    () => ({ user, token, loading, login, register, logout, updateUser }),
    [user, token, loading, login, register, logout, updateUser],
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
