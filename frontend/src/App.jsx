import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'
import { ROLES } from './constants/roles.js'
import { profilePath } from './constants/users.js'
import { NOTIFICATIONS_PATH } from './constants/notifications.js'
import { CHAT_PATH } from './constants/chat.js'
import { NOTICES_PATH } from './constants/notices.js'
import { GROUPS_PATH } from './constants/groups.js'
import { CALENDAR_PATH, INSTITUTIONAL_PRINT_PATH } from './constants/calendar.js'
import { MARKETPLACE_PATH } from './constants/marketplace.js'
import { SPORTS_PATH } from './constants/sports.js'
import ProtectedRoute from './routes/ProtectedRoute.jsx'
import PublicRoute from './routes/PublicRoute.jsx'
import LoadingScreen from './components/LoadingScreen.jsx'
import MainLayout from './components/layout/MainLayout.jsx'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import Recover from './pages/Recover.jsx'
import ResetPassword from './pages/ResetPassword.jsx'
import ChangePassword from './pages/ChangePassword.jsx'
import { CHANGE_PASSWORD_PATH, RECOVER_PATH } from './constants/auth.js'
import Feed from './pages/Feed.jsx'
import Marketplace from './pages/Marketplace.jsx'
import ProductDetail from './pages/ProductDetail.jsx'
import Notices from './pages/Notices.jsx'
import NoticeDetail from './pages/NoticeDetail.jsx'
import Calendar from './pages/Calendar.jsx'
import InstitutionalCalendarPrint from './pages/InstitutionalCalendarPrint.jsx'
import Sports from './pages/Sports.jsx'
import Groups from './pages/Groups.jsx'
import GroupPage from './pages/GroupPage.jsx'
import Chat from './pages/Chat.jsx'
import Profile from './pages/Profile.jsx'
import Friends from './pages/Friends.jsx'
import Notifications from './pages/Notifications.jsx'
import PostDetail from './pages/PostDetail.jsx'
import ModerationHistory from './pages/ModerationHistory.jsx'
import { MODERATION_PATH } from './constants/moderation.js'
import AdminPanel from './pages/AdminPanel.jsx'
import NotFound from './pages/NotFound.jsx'

// "/" manda a /feed o a /login según haya sesión
function RootRedirect() {
  const { user, loading } = useAuth()
  if (loading) return <LoadingScreen />
  return <Navigate to={user ? '/feed' : '/login'} replace />
}

// "/perfil" manda a tu perfil público (/u/<tu username>). Ya está dentro de ProtectedRoute: hay sesión.
function MyProfileRedirect() {
  const { user } = useAuth()
  return <Navigate to={profilePath(user.username)} replace />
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
          <Route path={RECOVER_PATH} element={<Recover />} />
          <Route path={`${RECOVER_PATH}/:token`} element={<ResetPassword />} />
        </Route>

        {/* Cambio obligatorio de la contraseña temporal: con sesión pero SIN el layout (no se puede usar nada más) */}
        <Route element={<ProtectedRoute allowPasswordChange />}>
          <Route path={CHANGE_PASSWORD_PATH} element={<ChangePassword />} />
        </Route>

        {/* Protegidas: ProtectedRoute revisa la sesión → MainLayout pinta el marco
            → la página hija se dibuja dentro del <Outlet /> de MainLayout */}
        <Route element={<ProtectedRoute />}>
          {/* Vista de impresión del calendario institucional: con sesión pero SIN el layout (es una hoja para imprimir) */}
          <Route path={INSTITUTIONAL_PRINT_PATH} element={<InstitutionalCalendarPrint />} />
          <Route element={<MainLayout />}>
            <Route path="/feed" element={<Feed />} />
            <Route path={MARKETPLACE_PATH} element={<Marketplace />} />
            <Route path={`${MARKETPLACE_PATH}/:id`} element={<ProductDetail />} />
            <Route path={NOTICES_PATH} element={<Notices />} />
            <Route path={`${NOTICES_PATH}/:id`} element={<NoticeDetail />} />
            <Route path={CALENDAR_PATH} element={<Calendar />} />
            <Route path={SPORTS_PATH} element={<Sports />} />
            <Route path={GROUPS_PATH} element={<Groups />} />
            <Route path={`${GROUPS_PATH}/:id`} element={<GroupPage />} />
            {/* Un solo Route con el id opcional: al cambiar de conversación la página (y la bandeja) no se vuelve a montar */}
            <Route path={`${CHAT_PATH}/:conversationId?`} element={<Chat />} />
            <Route path="/u/:username" element={<Profile />} />
            <Route path="/perfil" element={<MyProfileRedirect />} />
            <Route path="/amigos" element={<Friends />} />
            <Route path={NOTIFICATIONS_PATH} element={<Notifications />} />
            <Route path="/posts/:id" element={<PostDetail />} />
            <Route path={MODERATION_PATH} element={<ModerationHistory />} />

            {/* Solo Administrador */}
            <Route element={<ProtectedRoute roles={[ROLES.ADMINISTRADOR]} />}>
              <Route path="/admin" element={<AdminPanel />} />
            </Route>

            {/* Cualquier otra ruta (con sesión) */}
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
