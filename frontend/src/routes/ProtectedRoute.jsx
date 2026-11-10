import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import LoadingScreen from '../components/LoadingScreen.jsx'

// Solo deja pasar a usuarios con sesión.
// roles (opcional): lista de roles permitidos, ej. roles={[ROLES.ADMINISTRADOR]}
// Se usa envolviendo rutas: <Route element={<ProtectedRoute />}> ...rutas hijas... </Route>
function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth()

  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" replace />
  if (roles && !roles.includes(user.role)) return <Navigate to="/feed" replace />

  return children ?? <Outlet />
}

export default ProtectedRoute
