import { useEffect, useState } from 'react'
import * as postsApi from '../api/posts.js'
import { getErrorMessage } from '../api/axios.js'
import { useAuth } from '../context/AuthContext.jsx'

// Los niveles dependen del ROL (el backend solo devuelve los permitidos).
// Se piden una vez por rol y se comparten entre todos los selectores.
// Se guardan por rol para que, si cierras sesión y entra alguien con otro rol, no se usen los anteriores.
const cacheByRole = new Map() // rol → promesa de { levels, default_level }

// → { levels: [{ id, name }], defaultLevel: 'Amigos', error }
export function useLevels() {
  const { user } = useAuth()
  const role = user?.role
  const [result, setResult] = useState({ role: null, levels: [], defaultLevel: null })
  const [error, setError] = useState('')

  useEffect(() => {
    if (!role) return
    let cancelled = false
    if (!cacheByRole.has(role)) cacheByRole.set(role, postsApi.getLevels())
    cacheByRole.get(role).then(
      (data) => {
        if (!cancelled) setResult({ role, levels: data.levels, defaultLevel: data.default_level })
      },
      (err) => {
        cacheByRole.delete(role) // permite reintentar la próxima vez
        if (!cancelled) setError(getErrorMessage(err))
      },
    )
    return () => {
      cancelled = true
    }
  }, [role])

  // Mientras carga el rol nuevo no se muestran los niveles del rol anterior
  const current = result.role === role ? result : { levels: [], defaultLevel: null }
  return { levels: current.levels, defaultLevel: current.defaultLevel, error }
}
