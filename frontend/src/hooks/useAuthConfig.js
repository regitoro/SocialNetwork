import { useEffect, useState } from 'react'
import * as authApi from '../api/auth.js'

// Configuración pública de las cuentas (GET /auth/config): por ahora, los dominios de correo permitidos.
// La lista vive SOLO en el .env del backend (ALLOWED_EMAIL_DOMAINS); aquí se pide una vez y se comparte entre el
// registro y "Crear usuario" del panel.
let configPromise = null

// → { allowedEmailDomains: ['uvaq.edu.mx'] | null }  (null mientras carga o si falló: el backend valida igual)
export function useAuthConfig() {
  const [domains, setDomains] = useState(null)

  useEffect(() => {
    let cancelled = false
    configPromise ??= authApi.getConfig()
    configPromise.then(
      (data) => !cancelled && setDomains(data.allowed_email_domains),
      () => {
        configPromise = null // permite reintentar la próxima vez
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  return { allowedEmailDomains: domains }
}
