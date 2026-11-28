import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import AuthScene from '../components/auth/AuthScene.jsx'
import ChangePasswordForm from '../components/users/ChangePasswordForm.jsx'
import { AUTH_SUBTLE_LINK } from '../components/auth/authStyles.js'
import { displayName } from '../utils/username.js'

// /cambiar-contrasena: pantalla OBLIGATORIA (sin el layout) para quien entró con una contraseña temporal (la creó o
// restableció un Administrador). ProtectedRoute manda aquí desde cualquier otra ruta hasta que la cambie; el
// backend tampoco deja usar nada más. Si no hace falta cambiarla, regresa al Feed.
function ChangePassword() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  if (!user.must_change_password) return <Navigate to="/feed" replace />

  return (
    <AuthScene
      title="Cambia tu contraseña"
      subtitle={
        <>
          Hola, <strong className="font-semibold text-white">{displayName(user)}</strong>. Entraste con una contraseña
          temporal: elige una nueva para seguir.
        </>
      }
    >
      <ChangePasswordForm
        variant="auth"
        currentLabel="Contraseña temporal"
        submitLabel="Guardar y continuar"
        onDone={() => navigate('/feed', { replace: true })}
      />
      <p className="mt-7 text-center">
        <button type="button" onClick={() => logout()} className={AUTH_SUBTLE_LINK}>
          Cerrar sesión
        </button>
      </p>
    </AuthScene>
  )
}

export default ChangePassword
