import { useCallback, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { FriendRequestsProvider } from '../../context/FriendRequestsContext.jsx'
import { NotificationsProvider } from '../../context/NotificationsContext.jsx'
import NotificationToast from '../notifications/NotificationToast.jsx'
import Navbar from './Navbar.jsx'
import Sidebar from './Sidebar.jsx'

// Marco de todas las páginas con sesión: Navbar arriba, Sidebar a la izquierda
// y la página actual en <Outlet /> (React Router pone ahí la ruta hija que coincida).
// NotificationsProvider: notificaciones (campana, /notificaciones, aviso flotante y título de la pestaña).
// FriendRequestsProvider: el contador de solicitudes se carga al entrar con sesión (lo usan el menú y /amigos).
// Los dos se cargan al entrar con sesión y se actualizan en tiempo real por Socket.IO.
function MainLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const closeSidebar = useCallback(() => setSidebarOpen(false), [])

  return (
    <NotificationsProvider>
      <FriendRequestsProvider>
        <div className="min-h-screen bg-gray-50">
          <Navbar onMenuClick={() => setSidebarOpen(true)} />
          <Sidebar open={sidebarOpen} onClose={closeSidebar} />

          {/* En escritorio se deja el espacio del Sidebar fijo (w-64) */}
          <main className="lg:pl-64">
            <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
              <Outlet />
            </div>
          </main>

          {/* Aviso flotante cuando llega una notificación nueva */}
          <NotificationToast />
        </div>
      </FriendRequestsProvider>
    </NotificationsProvider>
  )
}

export default MainLayout
