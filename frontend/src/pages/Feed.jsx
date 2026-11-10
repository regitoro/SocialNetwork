import { useAuth } from '../context/AuthContext.jsx'

function Feed() {
  const { user, logout } = useAuth()

  return (
    <div>
      <h1 className="text-2xl font-bold">Feed</h1>

      {/* TEMPORAL: solo para probar el login */}
      <div className="mt-4 flex items-center gap-4 rounded-lg border border-gray-200 bg-white p-4">
        <p>
          Hola, <span className="font-semibold">{user.username}</span> ({user.role})
        </p>
        <button
          type="button"
          onClick={logout}
          className="rounded-lg bg-gray-800 px-3 py-1.5 text-sm text-white hover:bg-gray-900"
        >
          Cerrar sesión
        </button>
      </div>
    </div>
  )
}

export default Feed
