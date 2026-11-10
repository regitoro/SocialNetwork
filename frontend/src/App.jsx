import { BrowserRouter, Routes, Route, Navigate, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'
import { ROLES } from './constants/roles.js'
import ProtectedRoute from './routes/ProtectedRoute.jsx'
import PublicRoute from './routes/PublicRoute.jsx'
import LoadingScreen from './components/LoadingScreen.jsx'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import Recover from './pages/Recover.jsx'
import Feed from './pages/Feed.jsx'
import Marketplace from './pages/Marketplace.jsx'
import News from './pages/News.jsx'
import Calendar from './pages/Calendar.jsx'
import Teams from './pages/Teams.jsx'
import Chat from './pages/Chat.jsx'
import Profile from './pages/Profile.jsx'
import Admin from './pages/Admin.jsx'
import NotFound from './pages/NotFound.jsx'

// Menú temporal para probar la navegación.
// Se reemplazará por Navbar/Sidebar (según el rol) más adelante.
const links = [
  { to: '/feed', label: 'Feed' },
  { to: '/marketplace', label: 'Marketplace' },
  { to: '/noticias', label: 'Noticias' },
  { to: '/calendario', label: 'Calendario' },
  { to: '/equipos', label: 'Equipos' },
  { to: '/chat', label: 'Chat' },
  { to: '/perfil', label: 'Perfil' },
  { to: '/admin', label: 'Admin', roles: [ROLES.ADMINISTRADOR] },
]

// Diseño de las páginas con sesión: menú arriba y la página actual (<Outlet />) abajo
function AppLayout() {
  const { user } = useAuth()
  const visibleLinks = links.filter((link) => !link.roles || link.roles.includes(user.role))

  return (
    <>
      <nav className="flex flex-wrap gap-4 border-b border-gray-200 bg-white p-4">
        {visibleLinks.map((link) => (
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
        <Outlet />
      </main>
    </>
  )
}

// "/" manda a /feed o a /login según haya sesión
function RootRedirect() {
  const { user, loading } = useAuth()
  if (loading) return <LoadingScreen />
  return <Navigate to={user ? '/feed' : '/login'} replace />
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RootRedirect />} />

        {/* Públicas: si ya hay sesión redirigen a /feed */}
        <Route element={<PublicRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/registro" element={<Register />} />
          <Route path="/recuperar" element={<Recover />} />
        </Route>

        {/* Protegidas: necesitan sesión */}
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/feed" element={<Feed />} />
            <Route path="/marketplace" element={<Marketplace />} />
            <Route path="/noticias" element={<News />} />
            <Route path="/calendario" element={<Calendar />} />
            <Route path="/equipos" element={<Teams />} />
            <Route path="/chat" element={<Chat />} />
            <Route path="/perfil" element={<Profile />} />

            {/* Solo Administrador */}
            <Route element={<ProtectedRoute roles={[ROLES.ADMINISTRADOR]} />}>
              <Route path="/admin" element={<Admin />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
