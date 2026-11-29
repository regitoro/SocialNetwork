import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { RefreshCw, Search, UserPlus, UsersRound } from 'lucide-react'
import * as adminApi from '../../api/admin.js'
import { getErrorMessage } from '../../api/axios.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useDebounce } from '../../hooks/useDebounce.js'
import { usePageQuery } from '../../hooks/usePageQuery.js'
import { ROLES } from '../../constants/roles.js'
import { ADMIN_PAGE_SIZE, STATUS_FILTERS, USER_STATUS } from '../../constants/admin.js'
import { profilePath } from '../../constants/users.js'
import Avatar from '../ui/Avatar.jsx'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import Pagination from '../ui/Pagination.jsx'
import FeedbackToast from '../ui/FeedbackToast.jsx'
import { ApprovalButtons, RenameButton, ResetPasswordButton, RoleSelect, StatusButton, UserStatusBadge } from './AdminUserActions.jsx'
import RenameUserModal from './RenameUserModal.jsx'
import { UserModerationModal, WarningsButton } from './UserModeration.jsx'
import CreateUserModal from './CreateUserModal.jsx'
import { TempPasswordModal } from './TempPassword.jsx'
import { displayName } from '../../utils/username.js'
import UserName from '../ui/UserName.jsx'

// ?status= válido de la URL (la notificación account_request lleva a ?tab=usuarios&status=pending), o '' (todos)
const readUrlStatus = (value) => (Object.values(USER_STATUS).includes(value) ? value : '')

const dateFormat = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
const formatDate = (date) => dateFormat.format(new Date(date))

// Texto del diálogo de confirmación para cada acción pendiente
function getConfirmProps(pending) {
  const { user } = pending
  if (pending.type === 'approve') {
    return {
      title: `¿Aprobar la cuenta de ${displayName(user)}?`,
      message: `Podrá iniciar sesión como ${user.role}. Se le enviará el correo simulado "Tu cuenta fue aprobada".`,
      confirmLabel: 'Aprobar',
      loadingLabel: 'Aprobando...',
      danger: false,
    }
  }
  if (pending.type === 'reject') {
    return {
      title: `¿Rechazar la cuenta de ${displayName(user)}?`,
      message: 'La cuenta se borrará y esa persona tendrá que registrarse de nuevo. Esta acción no se puede deshacer.',
      confirmLabel: 'Rechazar',
      loadingLabel: 'Rechazando...',
      danger: true,
    }
  }
  if (pending.type === 'reset') {
    return {
      title: `¿Restablecer la contraseña de ${displayName(user)}?`,
      message:
        'Se generará una contraseña temporal nueva y se cerrarán todas sus sesiones. Tendrá que cambiarla al volver a entrar.',
      confirmLabel: 'Restablecer',
      loadingLabel: 'Restableciendo...',
      danger: true,
    }
  }
  if (pending.type === 'role') {
    return {
      title: `¿Cambiar el rol de ${displayName(user)} de ${user.role} a ${pending.role}?`,
      message: 'Sus permisos cambiarán de inmediato, aunque tenga la sesión abierta.',
      confirmLabel: 'Cambiar rol',
      loadingLabel: 'Cambiando...',
      danger: false,
    }
  }
  if (user.is_active) {
    return {
      title: `¿Suspender la cuenta de ${displayName(user)}?`,
      message:
        'Se cerrará su sesión en todos sus dispositivos y no podrá volver a entrar. Sus publicaciones y comentarios dejarán de verse hasta que reactives la cuenta (no se borran).',
      confirmLabel: 'Suspender',
      loadingLabel: 'Suspendiendo...',
      danger: true,
    }
  }
  return {
    title: `¿Reactivar la cuenta de ${displayName(user)}?`,
    message: 'Podrá iniciar sesión otra vez y sus publicaciones volverán a verse.',
    confirmLabel: 'Reactivar',
    loadingLabel: 'Reactivando...',
    danger: false,
  }
}

// Pestaña "Usuarios" del panel: búsqueda, filtros, tabla (tarjetas en celular), paginación y acciones (rol,
// suspender, aprobar o rechazar cuentas pendientes, restablecer contraseña y "Crear usuario").
// El filtro de estado también se lee de la URL (?status=pending) para llegar directo a las pendientes.
function UsersTab() {
  const { user: me } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlStatus = readUrlStatus(searchParams.get('status'))
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState(urlStatus)
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const [tempPassword, setTempPassword] = useState(null) // { user, temp_password } al restablecer

  // Si la URL trae otro ?status= con la pestaña ya montada (ej. tocas la notificación account_request), se aplica
  // (ajuste durante el render, patrón de React). Una URL SIN status no cambia nada: al pasar a otra pestaña del panel
  // el parámetro desaparece, y el filtro elegido se conserva.
  // lastUrlStatus sigue SOLO a la URL (no al selector): cambiar el selector actualiza la URL un render después.
  const [lastUrlStatus, setLastUrlStatus] = useState(urlStatus)
  if (lastUrlStatus !== urlStatus) {
    setLastUrlStatus(urlStatus)
    if (urlStatus) {
      setStatus(urlStatus)
      setPage(1)
    }
  }

  // Cambiar el filtro también lo guarda en la URL (sin agregar una entrada al historial)
  const changeStatus = (value) => {
    setStatus(value)
    setPage(1)
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set('status', value)
        else next.delete('status')
        return next
      },
      { replace: true },
    )
  }
  const q = useDebounce(query.trim(), 300)

  // Si cambia la búsqueda (ya con debounce) se vuelve a la página 1 (ajuste durante el render, patrón de React)
  const [lastQ, setLastQ] = useState(q)
  if (lastQ !== q) {
    setLastQ(q)
    setPage(1)
  }

  // Mientras llega la página nueva se sigue mostrando la anterior (la tabla no "salta")
  const { data, loading, error, retry, updateData } = usePageQuery(adminApi.getUsers, {
    q,
    role,
    status,
    page,
    limit: ADMIN_PAGE_SIZE,
  })
  // Reemplaza UNA fila con la versión que devolvió el backend (sin volver a pedir la tabla)
  const updateUser = (updated) =>
    updateData((prev) => ({ ...prev, users: prev.users.map((u) => (u.id === updated.id ? updated : u)) }))
  // Quita UNA fila (cuenta rechazada, o aprobada mientras se ven solo las pendientes)
  const removeUser = (userId) =>
    updateData((prev) => ({ ...prev, users: prev.users.filter((u) => u.id !== userId), total: prev.total - 1 }))

  // Acción esperando confirmación: { type: 'role', user, role } | { type: 'status' | 'approve' | 'reject' | 'reset', user }
  const [pending, setPending] = useState(null)
  // Aviso flotante: { id, ok, text }. id nuevo en cada aviso para que su tiempo empiece de cero.
  const [toast, setToast] = useState(null)
  const [historyUser, setHistoryUser] = useState(null) // usuario cuyo historial de avisos se está viendo
  const [renaming, setRenaming] = useState(null) // usuario cuyo nombre se está corrigiendo
  const closeToast = useCallback(() => setToast(null), [])
  const showToast = (ok, text) => setToast({ id: Date.now(), ok, text })

  // Los errores del backend (ej. "Debe existir al menos un administrador activo") salen en el Toast;
  // por eso aquí no se relanzan y el diálogo se cierra igual.
  const handleConfirm = async () => {
    const { user } = pending
    try {
      if (pending.type === 'approve') {
        const updated = await adminApi.approveUser(user.id)
        if (status === USER_STATUS.PENDING) removeUser(updated.id)
        else updateUser(updated)
        showToast(true, `Se aprobó la cuenta de ${displayName(updated)}`)
      } else if (pending.type === 'reject') {
        await adminApi.rejectUser(user.id)
        removeUser(user.id)
        showToast(true, `Se rechazó la cuenta de ${displayName(user)}`)
      } else if (pending.type === 'reset') {
        const result = await adminApi.resetUserPassword(user.id)
        updateUser(result.user)
        setTempPassword(result) // la contraseña se muestra una sola vez
      } else if (pending.type === 'role') {
        const updated = await adminApi.changeUserRole(user.id, pending.role)
        updateUser(updated)
        showToast(true, `${displayName(updated)} ahora es ${updated.role}`)
      } else {
        const updated = await adminApi.setUserStatus(user.id, !user.is_active)
        updateUser(updated)
        showToast(true, updated.is_active ? `Se reactivó la cuenta de ${displayName(updated)}` : `Se suspendió la cuenta de ${displayName(updated)}`)
      }
    } catch (err) {
      showToast(false, getErrorMessage(err))
    }
  }

  // Props comunes de cada usuario (tabla y tarjetas)
  const rowProps = (user) => ({
    user,
    isMe: user.id === me.id,
    onChangeRole: (newRole) => setPending({ type: 'role', user, role: newRole }),
    onToggleStatus: () => setPending({ type: 'status', user }),
    onApprove: () => setPending({ type: 'approve', user }),
    onReject: () => setPending({ type: 'reject', user }),
    onResetPassword: () => setPending({ type: 'reset', user }),
    onShowWarnings: () => setHistoryUser(user),
    onRename: () => setRenaming(user),
  })

  const users = data?.users ?? []
  const selectClass =
    'rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-gray-800 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none'

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Buscar por nombre, usuario o correo</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por nombre, usuario o correo"
            maxLength={100}
            className={`${selectClass} w-full pl-9`}
          />
        </label>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <select
            value={role}
            onChange={(event) => {
              setRole(event.target.value)
              setPage(1)
            }}
            aria-label="Filtrar por rol"
            className={selectClass}
          >
            <option value="">Todos los roles</option>
            {Object.values(ROLES).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(event) => changeStatus(event.target.value)}
            aria-label="Filtrar por estado"
            className={selectClass}
          >
            {STATUS_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold whitespace-nowrap text-white hover:brightness-110"
        >
          <UserPlus className="size-4" aria-hidden="true" />
          Crear usuario
        </button>
      </div>

      {data && (
        <p className="text-sm text-gray-600" aria-live="polite">
          {data.total === 1 ? '1 usuario' : `${data.total} usuarios`}
          {loading && <span className="text-gray-400"> · Cargando...</span>}
        </p>
      )}

      {error && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-surface p-6 text-center">
          <p className="text-sm text-red-700">No se pudo cargar la lista de usuarios. {error}</p>
          <button
            type="button"
            onClick={retry}
            className="flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] bg-white/[0.06] px-3 text-[13px] font-semibold text-gray-900 transition-colors hover:bg-white/[0.1]"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {!data && !error && <UsersSkeleton />}

      {data && !error && users.length === 0 && (
        <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center">
          <UsersRound className="size-10 accent-solid" aria-hidden="true" />
          <p className="mt-3 font-semibold text-gray-900">
            {status === USER_STATUS.PENDING && !q && !role ? 'No hay cuentas pendientes de aprobación' : 'No se encontraron usuarios'}
          </p>
          <p className="mt-1 text-sm text-gray-500">
            {status === USER_STATUS.PENDING && !q && !role
              ? 'Cuando alguien se registre aparecerá aquí.'
              : 'Prueba con otra búsqueda o cambia los filtros.'}
          </p>
        </div>
      )}

      {data && !error && users.length > 0 && (
        // Mientras llega la página nueva, la actual se ve un poco más clara
        <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          {/* Escritorio: tabla */}
          <div className="hidden overflow-x-auto rounded-[var(--radius-card)] border border-line bg-surface lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-gray-50 text-xs font-semibold text-gray-500">
                <tr>
                  <th scope="col" className="px-4 py-3">Usuario</th>
                  {/* El correo tiene su columna solo en pantallas muy anchas (2xl); si no, va debajo del @usuario */}
                  <th scope="col" className="hidden px-4 py-3 2xl:table-cell">Email</th>
                  <th scope="col" className="px-4 py-3">Rol</th>
                  <th scope="col" className="px-4 py-3">Estado</th>
                  <th scope="col" className="px-4 py-3 text-center">Advertencias</th>
                  {/* Registro y Posts solo en pantallas muy anchas: así caben las acciones (en celular van en la tarjeta) */}
                  <th scope="col" className="hidden px-4 py-3 2xl:table-cell">Registro</th>
                  <th scope="col" className="hidden px-4 py-3 text-right 2xl:table-cell">Posts</th>
                  <th scope="col" className="px-4 py-3">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map((user) => (
                  <UserRow key={user.id} {...rowProps(user)} />
                ))}
              </tbody>
            </table>
          </div>

          {/* Celular y tablet: tarjetas */}
          <ul className="space-y-3 lg:hidden">
            {users.map((user) => (
              <UserCard key={user.id} {...rowProps(user)} />
            ))}
          </ul>
        </div>
      )}

      {data && !error && (
        <Pagination page={data.page} totalPages={data.total_pages} onChange={setPage} disabled={loading} />
      )}

      <ConfirmDialog
        open={Boolean(pending)}
        {...(pending ? getConfirmProps(pending) : {})}
        onConfirm={handleConfirm}
        onClose={() => setPending(null)}
      />

      <CreateUserModal open={creating} onClose={() => setCreating(false)} onCreated={retry} />
      <UserModerationModal user={historyUser} onClose={() => setHistoryUser(null)} />
      <RenameUserModal
        user={renaming}
        onClose={() => setRenaming(null)}
        onSaved={(updated) => {
          updateUser(updated)
          showToast(true, `Nombre corregido: ${updated.full_name}`)
        }}
      />
      <TempPasswordModal result={tempPassword} onClose={() => setTempPassword(null)} />

      {toast && (
        <FeedbackToast key={toast.id} tone={toast.ok ? 'success' : 'error'} text={toast.text} onClose={closeToast} />
      )}
    </div>
  )
}

// Avatar, nombre completo y @usuario; enlaza al perfil, menos en una cuenta pendiente (su perfil no existe hasta aprobarla)
function UserIdentity({ user }) {
  const content = (
    <>
      <Avatar name={user.full_name || user.username} src={user.avatar_url} size="sm" />
      <span className="flex min-w-0 flex-col">
        <UserName user={user} layout="stacked" link={false} />
        <span className="truncate text-xs text-gray-500 2xl:hidden" title={user.email}>
          {user.email}
        </span>
      </span>
    </>
  )
  if (!user.is_approved) return <span className="flex min-w-0 items-center gap-3">{content}</span>
  return (
    <Link to={profilePath(user.username)} className="flex min-w-0 items-center gap-3 hover:underline">
      {content}
    </Link>
  )
}

// Acciones de una cuenta: Aprobar/Rechazar si está pendiente; si no, Suspender/Reactivar y Restablecer contraseña.
// En tu propia fila solo "Eres tú".
function UserActions({ user, isMe, onToggleStatus, onApprove, onReject, onResetPassword, onRename }) {
  if (!user.is_approved) return <ApprovalButtons user={user} onApprove={onApprove} onReject={onReject} />
  return (
    <div className="flex flex-wrap gap-2 lg:flex-nowrap">
      <StatusButton user={user} isMe={isMe} onClick={onToggleStatus} />
      {!isMe && <ResetPasswordButton user={user} onClick={onResetPassword} />}
      {!isMe && <RenameButton user={user} onClick={onRename} />}
    </div>
  )
}

function UserRow({ user, isMe, onChangeRole, onShowWarnings, ...actions }) {
  return (
    <tr className={isMe ? 'bg-primary-light/40' : undefined}>
      <td className="max-w-48 px-4 py-3">
        <UserIdentity user={user} />
      </td>
      <td className="hidden max-w-56 truncate px-4 py-3 text-gray-600 2xl:table-cell" title={user.email}>
        {user.email}
      </td>
      <td className="px-4 py-3">
        <RoleSelect user={user} disabled={isMe} onChange={onChangeRole} />
      </td>
      <td className="px-4 py-3">
        <UserStatusBadge user={user} />
      </td>
      <td className="px-4 py-3 text-center">
        <WarningsButton user={user} onClick={onShowWarnings} />
      </td>
      <td className="hidden px-4 py-3 whitespace-nowrap text-gray-600 2xl:table-cell">{formatDate(user.created_at)}</td>
      <td className="hidden px-4 py-3 text-right text-gray-600 tabular-nums 2xl:table-cell">{user.posts_count}</td>
      <td className="px-4 py-3">
        <UserActions user={user} isMe={isMe} {...actions} />
      </td>
    </tr>
  )
}

function UserCard({ user, isMe, onChangeRole, onShowWarnings, ...actions }) {
  return (
    <li className={`rounded-[var(--radius-card)] border border-line p-4  ${isMe ? 'bg-primary-light/40' : 'bg-surface'}`}>
      <div className="flex items-center justify-between gap-3">
        <UserIdentity user={user} />
        <UserStatusBadge user={user} />
      </div>
      <p className="mt-2 truncate text-sm text-gray-600" title={user.email}>
        {user.email}
      </p>
      <p className="mt-0.5 text-xs text-gray-500">
        Registro: {formatDate(user.created_at)} · {user.posts_count === 1 ? '1 publicación' : `${user.posts_count} publicaciones`}
      </p>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-500">
        Advertencias: <WarningsButton user={user} onClick={onShowWarnings} />
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="min-w-40 flex-1">
          <RoleSelect user={user} disabled={isMe} onChange={onChangeRole} />
        </div>
        <UserActions user={user} isMe={isMe} {...actions} />
      </div>
    </li>
  )
}

function UsersSkeleton() {
  return (
    <ul aria-hidden="true" className="divide-y divide-gray-100 rounded-[var(--radius-card)] border border-line bg-surface">
      {Array.from({ length: 5 }, (_, index) => (
        <li key={index} className="flex animate-pulse items-center gap-3 p-4">
          <div className="size-8 rounded-full bg-gray-200" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-32 rounded bg-gray-200" />
            <div className="h-2.5 w-48 rounded bg-gray-200" />
          </div>
        </li>
      ))}
    </ul>
  )
}

export default UsersTab
