import { Navigate, useNavigate } from 'react-router-dom'
import { KeyRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import AuthCard from '../components/AuthCard.jsx'
import ChangePasswordForm from '../components/users/ChangePasswordForm.jsx'

// /cambiar-contrasena: pantalla OBLIGATORIA (sin el layout) para quien entró con una contraseña temporal (la creó o
// restableció un Administrador). ProtectedRoute manda aquí desde cualquier otra ruta hasta que la cambie; el
// backend tampoco deja usar nada más. Si no hace falta cambiarla, regresa al Feed.
function ChangePassword() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  if (!user.must_change_password) return <Navigate to="/feed" replace />

  return (
    <AuthCard title="Cambia tu contraseña">
      <div className="mb-5 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
        <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          Hola, <strong>{user.username}</strong>. Entraste con una contraseña temporal: elige una nueva para seguir.
        </p>
      </div>
      <ChangePasswordForm
        currentLabel="Contraseña temporal"
        submitLabel="Guardar y continuar"
        onDone={() => navigate('/feed', { replace: true })}
      />
      <p className="mt-4 text-center text-sm">
        <button type="button" onClick={() => logout()} className="text-gray-600 hover:underline">
          Cerrar sesión
        </button>
      </p>
    </AuthCard>
  )
}

export default ChangePassword
