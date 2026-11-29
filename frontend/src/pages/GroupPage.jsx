import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  CalendarDays,
  Clock,
  Eye,
  FileText,
  Loader2,
  Lock,
  LogOut,
  MessagesSquare,
  RefreshCw,
  Settings,
  Trash2,
  UsersRound,
  SearchX,
} from 'lucide-react'
import * as groupsApi from '../api/groups.js'
import { getErrorMessage } from '../api/axios.js'
import { CHAT_KINDS } from '../constants/chat.js'
import { GROUP_EVENTS, groupAccent, GROUPS_PATH, MEMBER_STATUS, membersLabel } from '../constants/groups.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useGroups } from '../context/GroupsContext.jsx'
import { useSocket } from '../context/SocketContext.jsx'
import { useFeed } from '../hooks/useFeed.js'
import { usePageTitle } from '../hooks/usePageTitle.js'
import ChatWindow from '../components/chat/ChatWindow.jsx'
import GroupCalendar from '../components/calendar/GroupCalendar.jsx'
import CreateGroupModal from '../components/groups/CreateGroupModal.jsx'
import { GroupPrivacyBadge, GroupTypeBadge } from '../components/groups/GroupBadges.jsx'
import GroupJoinButton from '../components/groups/GroupJoinButton.jsx'
import GroupMembers from '../components/groups/GroupMembers.jsx'
import PostComposer from '../components/posts/PostComposer.jsx'
import PostList from '../components/posts/PostList.jsx'
import Avatar from '../components/ui/Avatar.jsx'
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx'
import CountBadge from '../components/ui/CountBadge.jsx'
import DropdownMenu from '../components/ui/DropdownMenu.jsx'
import Tabs from '../components/ui/Tabs.jsx'
import { displayName } from '../utils/username.js'
import { GroupAvatar } from '../components/groups/GroupCard.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import { buttonClasses } from '../components/ui/buttonStyles.js'

// Pestañas del grupo (la activa va en la URL: ?tab=chat)
const TAB_IDS = Object.freeze({ POSTS: 'publicaciones', CHAT: 'chat', MEMBERS: 'miembros', CALENDAR: 'calendario' })

// Página /equipos/:id. key={id}: al pasar de un grupo a otro, todo empieza de cero.
function GroupPageRoute() {
  const { id } = useParams()
  return <GroupPage key={id} groupId={Number(id)} />
}

// Todo lo que se muestra sale de permissions (lo calcula el backend con getGroupPermissions):
// - No miembro: solo la información del grupo y el botón para entrar.
// - Administrador de la plataforma que no es miembro: aviso de moderador y solo las publicaciones, en modo lectura.
// - Miembro: pestañas Publicaciones, Chat, Miembros y Calendario.
function GroupPage({ groupId }) {
  const navigate = useNavigate()
  const { expectRemoval } = useGroups()
  const [data, setData] = useState(null) // { group, permissions }
  const [status, setStatus] = useState('loading') // loading | ready | notfound | error
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(null) // 'leave' | 'delete'

  usePageTitle(data?.group.name ?? 'Equipos')

  const apply = useCallback((result) => {
    setData(result)
    setStatus('ready')
  }, [])
  const fail = useCallback((err) => {
    setStatus([400, 404].includes(err.response?.status) ? 'notfound' : 'error')
    setError(getErrorMessage(err))
  }, [])

  useEffect(() => {
    let cancelled = false
    groupsApi.getGroup(groupId).then(
      (result) => !cancelled && apply(result),
      (err) => !cancelled && fail(err),
    )
    return () => {
      cancelled = true
    }
  }, [groupId, apply, fail])

  // Vuelve a pedir el grupo en silencio (ej. cambió el número de miembros)
  const refresh = useCallback(() => groupsApi.getGroup(groupId).then(apply, () => {}), [groupId, apply])

  if (status === 'loading') {
    return (
      <p className="flex items-center justify-center gap-2 py-16 text-gray-500" aria-busy="true">
        <Loader2 className="size-6 animate-spin" aria-hidden="true" />
        <span className="sr-only">Cargando grupo...</span>
      </p>
    )
  }

  if (status !== 'ready') {
    const notFound = status === 'notfound'
    return (
      <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center">
        <SearchX className="size-10 accent-solid" aria-hidden="true" />
        <p className="mt-3 font-semibold text-gray-900">{notFound ? 'Este grupo no existe o fue eliminado' : 'No se pudo cargar el grupo'}</p>
        {!notFound && <p className="mt-1 text-sm text-gray-500">{error}</p>}
        {notFound ? (
          <Link to={GROUPS_PATH} className="mt-6 rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:brightness-110">
            Ver mis grupos
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              setStatus('loading')
              groupsApi.getGroup(groupId).then(apply, fail)
            }}
            className="mt-6 flex items-center gap-2 rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-white/[0.04]"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        )}
      </div>
    )
  }

  const { group, permissions } = data
  const moderatorOnly = permissions.is_platform_admin && !permissions.is_member

  // Salir o borrar: el evento group:removed también te llega a ti; expectRemoval evita el aviso
  const confirmLeave = async () => {
    expectRemoval(group.id)
    apply(await groupsApi.leaveGroup(group.id))
  }
  const confirmDelete = async () => {
    expectRemoval(group.id)
    await groupsApi.deleteGroup(group.id)
    navigate(GROUPS_PATH, { replace: true })
  }

  return (
    <>
      <GroupHeader
        group={group}
        permissions={permissions}
        onChange={apply}
        onEdit={() => setEditing(true)}
        onLeave={() => setConfirm('leave')}
        onDelete={() => setConfirm('delete')}
      />

      {moderatorOnly && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-[var(--radius-control)] border border-amber-500/30 bg-amber-500/10 p-3 text-sm font-medium text-amber-700">
          <Eye className="size-4 shrink-0" aria-hidden="true" />
          Estás viendo este grupo como moderador
        </p>
      )}

      {permissions.can_view_content ? (
        <GroupContent group={group} permissions={permissions} moderatorOnly={moderatorOnly} onMembersChange={refresh} />
      ) : (
        <LockedContent group={group} />
      )}

      <CreateGroupModal open={editing} group={group} onClose={() => setEditing(false)} onSaved={apply} />
      <ConfirmDialog
        open={confirm === 'leave'}
        title={`¿Salir de ${group.name}?`}
        message={group.is_private ? 'Para volver tendrás que enviar otra solicitud.' : 'Podrás volver a unirte cuando quieras.'}
        confirmLabel="Salir"
        loadingLabel="Saliendo..."
        onConfirm={confirmLeave}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title={`¿Eliminar ${group.name}?`}
        message="Se borrarán sus publicaciones, el chat y los miembros. Esta acción no se puede deshacer."
        onConfirm={confirmDelete}
        onClose={() => setConfirm(null)}
      />
    </>
  )
}

// Nombre, descripción, insignias, número de miembros, quién lo creó y el botón según tu estado.
// "Configuración" (editar o borrar) solo para quien puede (admin principal o Administrador de la plataforma).
function GroupHeader({ group, permissions, onChange, onEdit, onLeave, onDelete }) {
  return (
    // Encabezado con el color de acento del grupo (barra de arriba e ícono con sus iniciales)
    <header
      style={{ '--accent': groupAccent(group.id) }}
      className="relative mb-5 overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface p-5 sm:p-6"
    >
      <span className="absolute inset-x-0 top-0 h-[3px] accent-fill opacity-80" aria-hidden="true" />
      <div className="flex items-start gap-4">
        <GroupAvatar group={group} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] leading-tight font-semibold tracking-title break-words text-gray-950 sm:text-[30px]">{group.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-gray-500">
            <GroupTypeBadge type={group.type} />
            <GroupPrivacyBadge isPrivate={group.is_private} />
            <span className="flex items-center gap-1">
              <UsersRound className="size-4" aria-hidden="true" />
              {membersLabel(group.members_count)}
            </span>
          </p>
        </div>
        <DropdownMenu
          label="Configuración del grupo"
          icon={Settings}
          items={[
            permissions.can_edit_group && { label: 'Editar grupo', icon: Settings, onClick: onEdit },
            permissions.can_delete_group && { label: 'Eliminar grupo', icon: Trash2, onClick: onDelete, danger: true },
          ]}
        />
      </div>

      {group.description && (
        <p className="mt-4 max-w-[70ch] text-[15px] leading-relaxed break-words whitespace-pre-wrap text-gray-700">{group.description}</p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="flex items-center gap-2 text-sm text-gray-500">
          <Avatar name={group.owner.full_name || group.owner.username} src={group.owner.avatar_url} size="xs" />
          Creado por <span className="font-medium text-gray-700">{displayName(group.owner)}</span>
        </p>
        {permissions.can_leave ? (
          <button type="button" onClick={onLeave} className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
            <LogOut className="size-4" aria-hidden="true" />
            Salir del grupo
          </button>
        ) : (
          <GroupJoinButton group={group} onChange={onChange} />
        )}
      </div>
    </header>
  )
}

// Lo que ve quien no es miembro (ni Administrador): solo la invitación a entrar
function LockedContent({ group }) {
  const pending = group.my_status === MEMBER_STATUS.PENDING
  return (
    <EmptyState
      icon={pending ? Clock : Lock}
      accent={pending ? 'market' : undefined}
      title={pending ? 'Tu solicitud está pendiente' : 'Solo los miembros ven el contenido del grupo'}
      text={
        pending
          ? 'Un admin del grupo la revisará pronto.'
          : group.is_private
            ? 'Envía una solicitud para unirte.'
            : 'Únete para ver las publicaciones, el chat y los eventos.'
      }
    />
  )
}

// Pestañas del grupo. El moderador (Administrador no miembro) solo ve las publicaciones, sin participar.
function GroupContent({ group, permissions, moderatorOnly, onMembersChange }) {
  const { user } = useAuth()
  const socket = useSocket()
  const [searchParams, setSearchParams] = useSearchParams()
  // Mensajes sin leer del chat (insignia de la pestaña): empieza con el del backend y sube con cada mensaje nuevo
  // de otro mientras el chat no está abierto
  const [unread, setUnread] = useState(group.unread_count ?? 0)

  const tabs = moderatorOnly
    ? [{ id: TAB_IDS.POSTS, label: 'Publicaciones', icon: FileText }]
    : [
        { id: TAB_IDS.POSTS, label: 'Publicaciones', icon: FileText },
        {
          id: TAB_IDS.CHAT,
          label: 'Chat',
          icon: MessagesSquare,
          badge: <CountBadge count={unread} label={`${unread} mensajes sin leer`} />,
        },
        { id: TAB_IDS.MEMBERS, label: 'Miembros', icon: UsersRound },
        { id: TAB_IDS.CALENDAR, label: 'Calendario', icon: CalendarDays },
      ]
  const requested = searchParams.get('tab')
  const tab = tabs.some((t) => t.id === requested) ? requested : TAB_IDS.POSTS
  const chatOpen = tab === TAB_IDS.CHAT

  // Al abrir el chat, ChatWindow lo marca como leído
  if (chatOpen && unread !== 0) setUnread(0) // ajuste durante el render (patrón de React)

  useEffect(() => {
    if (!socket || chatOpen || moderatorOnly) return
    const handleMessage = ({ message, group_id: id }) => {
      if (id === group.id && message.sender_id !== user.id) setUnread((count) => count + 1)
    }
    socket.on(GROUP_EVENTS.MESSAGE_NEW, handleMessage)
    return () => socket.off(GROUP_EVENTS.MESSAGE_NEW, handleMessage)
  }, [socket, chatOpen, moderatorOnly, group.id, user.id])

  return (
    <>
      <Tabs
        label="Secciones del grupo"
        tabs={tabs}
        active={tab}
        onChange={(id) => setSearchParams(id === TAB_IDS.POSTS ? {} : { tab: id }, { replace: true })}
      />

      {tab === TAB_IDS.POSTS && <GroupPosts groupId={group.id} permissions={permissions} />}

      {chatOpen && (
        // El chat necesita un alto fijo para tener su propio scroll
        <div className="flex h-[calc(100dvh-24rem)] min-h-[28rem] flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
          <ChatWindow kind={CHAT_KINDS.GROUP} chatId={group.id} />
        </div>
      )}

      {tab === TAB_IDS.MEMBERS && (
        <GroupMembers groupId={group.id} permissions={permissions} onMembersChange={onMembersChange} />
      )}

      {tab === TAB_IDS.CALENDAR && <GroupCalendar groupId={group.id} permissions={permissions} />}
    </>
  )
}

// Publicaciones del grupo: el composer sin selector de nivel (solo los admins del grupo publican: can_post) y la
// lista con scroll infinito. Los miembros normales ven un aviso en lugar del composer.
// Reutiliza useFeed y PostList con las funciones del grupo.
function GroupPosts({ groupId, permissions }) {
  const fetchPage = useCallback((options) => groupsApi.getGroupPosts(groupId, options), [groupId])
  const create = useCallback((data, options) => groupsApi.createGroupPost(groupId, data, options), [groupId])
  const feed = useFeed(fetchPage, { create })

  return (
    <div className="mx-auto max-w-[680px]">
      {permissions.can_post && (
        <PostComposer onSubmit={feed.createPost} showLevel={false} placeholder="Escribe algo para el grupo..." />
      )}
      {!permissions.can_post && permissions.is_member && (
        <p className="text-center text-xs text-gray-500">Solo los administradores del grupo pueden publicar</p>
      )}
      <div className={permissions.can_post ? 'mt-6' : permissions.is_member ? 'mt-3' : ''}>
        <PostList
          feed={feed}
          empty={{
            icon: FileText,
            title: 'Aún no hay publicaciones en el grupo',
            text: permissions.can_post ? 'Comparte lo primero con tu equipo.' : undefined,
          }}
          cardProps={{ showGroup: false, canModerate: permissions.can_manage_members }}
        />
      </div>
    </div>
  )
}

export default GroupPageRoute
