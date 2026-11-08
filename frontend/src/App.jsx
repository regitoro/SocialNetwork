import { BrowserRouter, Routes, Route, Navigate, NavLink } from 'react-router-dom'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import Feed from './pages/Feed.jsx'
import Marketplace from './pages/Marketplace.jsx'
import News from './pages/News.jsx'
import Calendar from './pages/Calendar.jsx'
import Teams from './pages/Teams.jsx'
import Chat from './pages/Chat.jsx'
import Profile from './pages/Profile.jsx'
import NotFound from './pages/NotFound.jsx'

// Menú temporal para probar la navegación.
// Se reemplazará por Navbar/Sidebar (según el rol) en el paso 3.
const links = [
  { to: '/login', label: 'Iniciar sesión' },
  { to: '/registro', label: 'Registro' },
  { to: '/feed', label: 'Feed' },
  { to: '/marketplace', label: 'Marketplace' },
  { to: '/noticias', label: 'Noticias' },
  { to: '/calendario', label: 'Calendario' },
  { to: '/equipos', label: 'Equipos' },
  { to: '/chat', label: 'Chat' },
  { to: '/perfil', label: 'Perfil' },
]

function App() {
  return (
    <BrowserRouter>
      <nav className="flex flex-wrap gap-4 border-b border-gray-200 bg-white p-4">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className={({ isActive }) =>
              isActive ? 'font-semibold text-blue-600' : 'text-gray-600 hover:text-gray-900'
            }
          >
            {link.label}
          </NavLink>
        ))}
      </nav>

      <main className="p-6">
        <Routes>
          <Route path="/" element={<Navigate to="/feed" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/registro" element={<Register />} />
          <Route path="/feed" element={<Feed />} />
          <Route path="/marketplace" element={<Marketplace />} />
          <Route path="/noticias" element={<News />} />
          <Route path="/calendario" element={<Calendar />} />
          <Route path="/equipos" element={<Teams />} />
          <Route path="/chat" element={<Chat />} />
          <Route path="/perfil" element={<Profile />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </BrowserRouter>
  )
}

export default App
