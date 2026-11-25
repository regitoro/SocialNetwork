import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { CHANGE_PASSWORD_PATH } from '../constants/auth.js'
import LoadingScreen from '../components/LoadingScreen.jsx'

// Solo deja pasar a usuarios con sesión.
// roles (opcional): lista de roles permitidos, ej. roles={[ROLES.ADMINISTRADOR]}
// Con una contraseña temporal (user.must_change_password) cualquier ruta protegida manda a /cambiar-contrasena
// (el backend tampoco deja usar nada más); allowPasswordChange: solo esa pantalla lo desactiva.
// Se usa envolviendo rutas: <Route element={<ProtectedRoute />}> ...rutas hijas... </Route>
function ProtectedRoute({ roles, allowPasswordChange = false, children }) {
  const { user, loading } = useAuth()

  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" replace />
  if (user.must_change_password && !allowPasswordChange) return <Navigate to={CHANGE_PASSWORD_PATH} replace />
  if (roles && !roles.includes(user.role)) return <Navigate to="/feed" replace />

  return children ?? <Outlet />
}

export default ProtectedRoute
