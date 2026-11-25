import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import LoadingScreen from '../components/LoadingScreen.jsx'

// Para /login, /registro, /recuperar y /recuperar/:token: si ya hay sesión, no tiene sentido verlas → /feed
function PublicRoute() {
  const { user, loading } = useAuth()

  if (loading) return <LoadingScreen />
  if (user) return <Navigate to="/feed" replace />

  return <Outlet />
}

export default PublicRoute
