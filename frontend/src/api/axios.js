import axios from 'axios'

// Instancia base: todas las peticiones a la API salen de aquí.
// La URL viene de las variables de entorno (.env) para poder cambiarla
// entre desarrollo (localhost) y producción (Railway/Render) sin tocar código.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
})

// Interceptor de peticiones: se ejecuta antes de cada request.
// Si hay un token guardado, lo agrega en el encabezado Authorization.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export default api
