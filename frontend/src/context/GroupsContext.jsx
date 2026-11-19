import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import * as groupsApi from '../api/groups.js'
import { GROUP_EVENTS, GROUP_REMOVED_REASONS, GROUPS_PATH, groupPath } from '../constants/groups.js'
import FeedbackToast from '../components/ui/FeedbackToast.jsx'
import { useSocket } from './SocketContext.jsx'

const GroupsContext = createContext(null)

// Texto del aviso según por qué ya no eres miembro (al salir tú no hay aviso: ya lo sabes)
const REMOVED_TEXTS = {
  [GROUP_REMOVED_REASONS.REMOVED]: (name) => `Ya no eres miembro de ${name}`,
  [GROUP_REMOVED_REASONS.DELETED]: (name) => `El grupo ${name} fue eliminado`,
}

// Estado global de los grupos. Se monta en MainLayout (solo existe con sesión).
// - unreadCount: grupos con mensajes sin leer (opción "Equipos" del menú). Se carga al entrar y se actualiza con
//   group:unread-count.
// - group:removed: si estás viendo ese grupo te lleva a /equipos y muestra un aviso ("Ya no eres miembro de ...").
//   expectRemoval(groupId): la página lo llama justo antes de que TÚ salgas del grupo o lo borres, para que ese
//   evento (que también te llega a ti) no muestre el aviso.
export function GroupsProvider({ children }) {
  const socket = useSocket()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [unreadCount, setUnreadCount] = useState(0)
  const [toast, setToast] = useState(null) // { id, text }

  // En refs: solo se consultan al llegar el evento (cambiarlos no debe volver a suscribir el socket)
  const pathnameRef = useRef(pathname)
  useEffect(() => {
    pathnameRef.current = pathname
  })
  const expectedRef = useRef(new Set())

  const refreshCount = useCallback(() => groupsApi.getUnreadCount().then(setUnreadCount, () => {}), [])

  useEffect(() => {
    refreshCount()
  }, [refreshCount])

  const expectRemoval = useCallback((groupId) => {
    expectedRef.current.add(groupId)
  }, [])

  useEffect(() => {
    if (!socket) return

    const handleCount = ({ unread_count }) => setUnreadCount(unread_count)

    const handleRemoved = ({ group_id: groupId, group_name: name, reason }) => {
      const expected = expectedRef.current.delete(groupId)
      const viewing = pathnameRef.current === groupPath(groupId)
      if (viewing && !expected) navigate(GROUPS_PATH, { replace: true })
      const text = REMOVED_TEXTS[reason]
      if (text && !expected) setToast({ id: Date.now(), text: text(name) })
    }

    socket.on(GROUP_EVENTS.UNREAD_COUNT, handleCount)
    socket.on(GROUP_EVENTS.REMOVED, handleRemoved)
    socket.io.on('reconnect', refreshCount) // por si llegaron mensajes mientras no había conexión
    return () => {
      socket.off(GROUP_EVENTS.UNREAD_COUNT, handleCount)
      socket.off(GROUP_EVENTS.REMOVED, handleRemoved)
      socket.io.off('reconnect', refreshCount)
    }
  }, [socket, navigate, refreshCount])

  const closeToast = useCallback(() => setToast(null), [])

  const value = useMemo(() => ({ unreadCount, expectRemoval }), [unreadCount, expectRemoval])

  return (
    <GroupsContext.Provider value={value}>
      {children}
      {toast && <FeedbackToast key={toast.id} tone="info" text={toast.text} onClose={closeToast} />}
    </GroupsContext.Provider>
  )
}

// const { unreadCount, expectRemoval } = useGroups()
// oxlint-disable-next-line react/only-export-components
export function useGroups() {
  const context = useContext(GroupsContext)
  if (!context) {
    throw new Error('useGroups debe usarse dentro de <GroupsProvider>')
  }
  return context
}
