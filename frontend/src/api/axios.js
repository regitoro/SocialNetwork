import axios from 'axios'

// Instancia base: todas las peticiones a la API salen de aquí.
// La URL viene de las variables de entorno (.env), así cambia entre local y producción.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Interceptor de petición: antes de enviar cada request,
// lee el token JWT guardado y lo agrega al header Authorization.
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error),
)

export default api
