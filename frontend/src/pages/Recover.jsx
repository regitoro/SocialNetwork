import { Link } from 'react-router-dom'
import AuthCard from '../components/AuthCard.jsx'

// Página vacía por ahora. Aquí irá la recuperación de contraseña (tabla recovers).
function Recover() {
  return (
    <AuthCard title="Recuperar contraseña">
      <p className="text-center text-gray-600">Próximamente.</p>
      <p className="mt-4 text-center text-sm">
        <Link to="/login" className="text-blue-600 hover:underline">
          Volver a iniciar sesión
        </Link>
      </p>
    </AuthCard>
  )
}

export default Recover
