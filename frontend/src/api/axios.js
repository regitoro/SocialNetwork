import axios from 'axios'

export const TOKEN_KEY = 'token'

// Instancia base: todas las peticiones a la API salen de aquí.
// La URL viene de las variables de entorno: en desarrollo (.env) http://localhost:3000/api; en producción
// (.env.production) /api, relativa: la misma página la sirve el backend, así que va al mismo origen.
// No se fija 'Content-Type': axios pone 'application/json' solo cuando envías un objeto, y con FormData
// deja que el navegador ponga 'multipart/form-data; boundary=...'. Si se fijara 'application/json' aquí,
// axios convertiría el FormData en JSON y los archivos se perderían.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
})

// Interceptor de petición: antes de enviar cada request,
// lee el token JWT guardado y lo agrega al header Authorization.
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_KEY)
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error),
)

// Interceptor de respuesta: si el backend responde 401 a una petición que
// llevaba token, ese token ya no sirve (expiró o es inválido): se borra y
// se manda al usuario a /login.
// Solo cuando la petición llevaba token: un 401 del login (contraseña mala)
// debe mostrarse en el formulario, no recargar la página.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const sentToken = Boolean(error.config?.headers?.Authorization)
    if (error.response?.status === 401 && sentToken) {
      localStorage.removeItem(TOKEN_KEY)
      if (window.location.pathname !== '/login') {
        window.location.assign('/login')
      }
    }
    return Promise.reject(error)
  },
)

// Saca el mensaje de error que manda el backend ({ message }) para mostrarlo en pantalla.
export function getErrorMessage(error) {
  if (error.response?.data?.message) return error.response.data.message
  if (error.request) return 'No se pudo conectar con el servidor'
  return 'Ocurrió un error inesperado'
}

export default api
