import { useCallback, useState } from 'react'
import { Outlet, useMatch } from 'react-router-dom'
import { CHAT_PATH } from '../../constants/chat.js'
import { GROUPS_PATH } from '../../constants/groups.js'
import { CALENDAR_PATH } from '../../constants/calendar.js'
import { MARKETPLACE_PATH } from '../../constants/marketplace.js'
import { ChatProvider } from '../../context/ChatContext.jsx'
import { FriendRequestsProvider } from '../../context/FriendRequestsContext.jsx'
import { NotificationsProvider } from '../../context/NotificationsContext.jsx'
import { ReportsProvider } from '../../context/ReportsContext.jsx'
import { PendingUsersProvider } from '../../context/PendingUsersContext.jsx'
import { GroupsProvider } from '../../context/GroupsContext.jsx'
import { SportsProvider } from '../../context/SportsContext.jsx'
import { SPORTS_PATH } from '../../constants/sports.js'
import NotificationToast from '../notifications/NotificationToast.jsx'
import ChatToast from '../chat/ChatToast.jsx'
import ModerationNotices from '../moderation/ModerationNotices.jsx'
import Navbar from './Navbar.jsx'
import Sidebar from './Sidebar.jsx'

// Marco de todas las páginas con sesión: Navbar arriba, Sidebar a la izquierda
// y la página actual en <Outlet /> (React Router pone ahí la ruta hija que coincida).
// NotificationsProvider: notificaciones (campana, /notificaciones, aviso flotante y título de la pestaña).
// FriendRequestsProvider: el contador de solicitudes se carga al entrar con sesión (lo usan el menú y /amigos).
// ChatProvider: contador de conversaciones sin leer (menú) y aviso flotante de mensajes nuevos.
// ReportsProvider: reportes pendientes (menú y panel; solo para el Administrador).
// PendingUsersProvider: cuentas por aprobar (menú y pestaña Usuarios; solo para el Administrador).
// GroupsProvider: grupos con mensajes sin leer (menú) y aviso cuando dejas de ser miembro de un grupo.
// SportsProvider: solicitudes de canchas pendientes (menú y pestaña Solicitudes; solo Administrador y Administrativo).
// Todos se cargan al entrar con sesión y se actualizan en tiempo real por Socket.IO.
function MainLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const closeSidebar = useCallback(() => setSidebarOpen(false), [])
  // El chat ocupa todo el alto disponible y es más ancho (dos paneles); las demás páginas, una columna centrada
  const isChat = Boolean(useMatch(`${CHAT_PATH}/*`))
  // El panel de administración (tabla de usuarios) y el calendario (mes + panel lateral) necesitan más ancho.
  const isAdmin = Boolean(useMatch('/admin'))
  const isCalendar = Boolean(useMatch(CALENDAR_PATH))
  // El Marketplace (cuadrícula de productos y detalle con galería) también
  const isMarketplace = Boolean(useMatch(`${MARKETPLACE_PATH}/*`))
  // Deportes (cuadrícula semanal de las canchas) también
  const isSports = Boolean(useMatch(SPORTS_PATH))
  const isWide = isAdmin || isCalendar || isMarketplace || isSports
  // La página de un grupo es un poco más ancha (pestañas y chat)
  const isGroup = Boolean(useMatch(`${GROUPS_PATH}/:id`))

  return (
    <NotificationsProvider>
      <FriendRequestsProvider>
        <ChatProvider>
          <ReportsProvider>
            <PendingUsersProvider>
              <GroupsProvider>
                <SportsProvider>
                <div className="min-h-screen bg-page">
                  <Navbar onMenuClick={() => setSidebarOpen(true)} />
                  <Sidebar open={sidebarOpen} onClose={closeSidebar} />

                  {/* En escritorio se deja el espacio del Sidebar fijo (w-64) */}
                  <main className="lg:pl-64">
                    {isChat ? (
                      // 100dvh - 4rem: todo el alto menos el Navbar (h-16). dvh respeta la barra del navegador en celular.
                      <div className="mx-auto h-[calc(100dvh-4rem)] w-full max-w-5xl">
                        <Outlet />
                      </div>
                    ) : (
                      <div className={`mx-auto w-full px-4 py-6 sm:px-6 ${isWide ? 'max-w-6xl' : isGroup ? 'max-w-3xl' : 'max-w-2xl'}`}>
                        <Outlet />
                      </div>
                    )}
                  </main>

                  {/* Avisos flotantes: notificación nueva y mensaje nuevo */}
                  <NotificationToast />
                  <ChatToast />
                  {/* Avisos de moderación sin confirmar: modal que solo se cierra con "Entendido" */}
                  <ModerationNotices />
                </div>
                </SportsProvider>
              </GroupsProvider>
            </PendingUsersProvider>
          </ReportsProvider>
        </ChatProvider>
      </FriendRequestsProvider>
    </NotificationsProvider>
  )
}

export default MainLayout
