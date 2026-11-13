import { usePageTitle } from '../hooks/usePageTitle.js'

// Tarjeta centrada que comparten Login, Registro y Recuperar
function AuthCard({ title, children }) {
  usePageTitle(title)

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h1 className="mb-6 text-center text-2xl font-bold text-gray-900">{title}</h1>
        {children}
      </div>
    </div>
  )
}

export default AuthCard
