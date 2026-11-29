import { useCallback, useState } from 'react'
import { Outlet, useLocation, useMatch } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { SIDEBAR_COLLAPSED_KEY, getSectionAccent } from '../../constants/navigation.js'
import { MEDIA, useMediaQuery } from '../../hooks/useMediaQuery.js'
import { CHAT_PATH } from '../../constants/chat.js'
import { GROUPS_PATH } from '../../constants/groups.js'
import { CALENDAR_PATH } from '../../constants/calendar.js'
import { MARKETPLACE_PATH } from '../../constants/marketplace.js'
import { NOTICES_PATH } from '../../constants/notices.js'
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
import MobileNav from './MobileNav.jsx'

// localStorage puede fallar (modo privado): entonces simplemente no se recuerda
function readCollapsed() {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true'
  } catch {
    return false
  }
}
function saveCollapsed(value) {
  try {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(value))
  } catch {
    // sin almacenamiento: solo dura esta visita
  }
}

// Marco de todas las páginas con sesión: Sidebar de vidrio a la izquierda (en celular, barra inferior + "Más"),
// barra superior de vidrio y la página actual en <Outlet /> (React Router pone ahí la ruta hija que coincida).
// MotionConfig reducedMotion="user": las animaciones de framer-motion respetan "reducir movimiento".
// NotificationsProvider: notificaciones (campana, /notificaciones, aviso flotante y título de la pestaña).
// FriendRequestsProvider: el contador de solicitudes se carga al entrar con sesión (lo usan el menú y /amigos).
// ChatProvider: contador de conversaciones sin leer (menú) y aviso flotante de mensajes nuevos.
// ReportsProvider: reportes pendientes (menú y panel; solo para el Administrador).
// PendingUsersProvider: cuentas por aprobar (menú y pestaña Usuarios; solo para el Administrador).
// GroupsProvider: grupos con mensajes sin leer (menú) y aviso cuando dejas de ser miembro de un grupo.
// SportsProvider: solicitudes de canchas pendientes (menú y pestaña Solicitudes; solo Administrador y Administrativo).
// Todos se cargan al entrar con sesión y se actualizan en tiempo real por Socket.IO.
function MainLayout() {
  const { pathname } = useLocation()
  // Celular: el menú completo ("Más") se abre como panel desde la izquierda
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), [])
  const openMobileMenu = useCallback(() => setMobileMenuOpen(true), [])

  // Sidebar colapsado (solo íconos): de md a lg siempre; desde lg, lo decide el usuario y se recuerda
  const isDesktop = useMediaQuery(MEDIA.LG)
  const [userCollapsed, setUserCollapsed] = useState(readCollapsed)
  const collapsed = !isDesktop || userCollapsed
  const toggleCollapsed = useCallback(() => {
    setUserCollapsed((prev) => {
      saveCollapsed(!prev)
      return !prev
    })
  }, [])

  // Acento de la sección actual (data-accent → --accent): iconos, chips y estados vacíos de la página
  const accent = getSectionAccent(pathname)

  // El chat ocupa todo el alto disponible (lista de conversaciones + conversación)
  const isChat = Boolean(useMatch(`${CHAT_PATH}/*`))
  // Ancho del contenido (ver DESIGN.md → Layout):
  // - Secciones con cuadrículas o tablas: todo el ancho (máx. 1600px).
  // - Perfil y página de un grupo: centrados en un ancho medio (encabezado + publicaciones legibles).
  // - Páginas de lectura (notificaciones, una publicación, avisos de moderación...): una columna.
  const isFull = [
    useMatch('/feed'),
    useMatch(`${CALENDAR_PATH}`),
    useMatch(`${MARKETPLACE_PATH}/*`),
    useMatch(`${NOTICES_PATH}/*`),
    useMatch(GROUPS_PATH),
    useMatch(SPORTS_PATH),
    useMatch('/amigos'),
    useMatch('/admin'),
  ].some(Boolean)
  const isGroupPage = useMatch(`${GROUPS_PATH}/:id`)
  const isProfile = useMatch('/u/:username')
  const isMedium = Boolean(isGroupPage || isProfile)
  const contentWidth = isFull ? 'max-w-[1600px]' : isMedium ? 'max-w-6xl' : 'max-w-2xl'

  return (
    <MotionConfig reducedMotion="user">
    <NotificationsProvider>
      <FriendRequestsProvider>
        <ChatProvider>
          <ReportsProvider>
            <PendingUsersProvider>
              <GroupsProvider>
                <SportsProvider>
                <div className="min-h-screen bg-page">
                  <Sidebar
                    collapsed={collapsed}
                    canToggle={isDesktop}
                    onToggleCollapsed={toggleCollapsed}
                    mobileOpen={mobileMenuOpen}
                    onMobileClose={closeMobileMenu}
                  />

                  {/* Columna principal: deja el espacio del Sidebar fijo (72px colapsado, 256px expandido) */}
                  <div className={`transition-[padding] duration-250 ease-out ${collapsed ? 'md:pl-[72px]' : 'md:pl-64'}`}>
                    <Navbar />
                    <main data-accent={accent}>
                      {isChat ? (
                        // Todo el alto menos la barra superior (4rem) y, en celular, la inferior (4rem + zona segura)
                        <div className="mx-auto h-[calc(100dvh-8rem-env(safe-area-inset-bottom))] w-full max-w-[1600px] md:h-[calc(100dvh-4rem)] md:p-4 lg:p-6">
                          <Outlet />
                        </div>
                      ) : (
                        // pb-24 en celular: espacio para la barra inferior
                        <div className={`mx-auto w-full px-4 pt-6 pb-24 sm:px-6 md:pb-10 lg:px-8 lg:pt-8 ${contentWidth}`}>
                          <Outlet />
                        </div>
                      )}
                    </main>
                  </div>

                  <MobileNav onMore={openMobileMenu} />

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
    </MotionConfig>
  )
}

export default MainLayout
