import { BrowserRouter, Routes, Route, NavLink, Navigate } from 'react-router-dom'

import Login from './pages/Login'
import Register from './pages/Register'
import Feed from './pages/Feed'
import Marketplace from './pages/Marketplace'
import News from './pages/News'
import Calendar from './pages/Calendar'
import Teams from './pages/Teams'
import Chat from './pages/Chat'
import Profile from './pages/Profile'

// Lista de rutas: la usamos para generar tanto los enlaces como las <Route>.
const routes = [
  { path: '/login', label: 'Iniciar sesión', element: <Login /> },
  { path: '/registro', label: 'Registro', element: <Register /> },
  { path: '/feed', label: 'Feed', element: <Feed /> },
  { path: '/marketplace', label: 'Marketplace', element: <Marketplace /> },
  { path: '/noticias', label: 'Noticias', element: <News /> },
  { path: '/calendario', label: 'Calendario', element: <Calendar /> },
  { path: '/equipos', label: 'Equipos', element: <Teams /> },
  { path: '/chat', label: 'Chat', element: <Chat /> },
  { path: '/perfil', label: 'Perfil', element: <Profile /> },
]

export default function App() {
  return (
    <BrowserRouter>
      {/* Navegación TEMPORAL para probar las rutas. Se reemplazará por Navbar/Sidebar. */}
      <nav className="flex flex-wrap gap-2 border-b border-gray-200 bg-white p-4">
        {routes.map(({ path, label }) => (
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) =>
              `rounded px-3 py-1 text-sm ${
                isActive ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-100'
              }`
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>

      <main className="p-6">
        <Routes>
          <Route path="/" element={<Navigate to="/feed" replace />} />
          {routes.map(({ path, element }) => (
            <Route key={path} path={path} element={element} />
          ))}
          <Route path="*" element={<h1 className="text-2xl font-bold">Página no encontrada</h1>} />
        </Routes>
      </main>
    </BrowserRouter>
  )
}
