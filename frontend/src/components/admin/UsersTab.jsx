import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleAlert, CircleCheck, RefreshCw, Search, UsersRound } from 'lucide-react'
import * as adminApi from '../../api/admin.js'
import { getErrorMessage } from '../../api/axios.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useDebounce } from '../../hooks/useDebounce.js'
import { ROLES } from '../../constants/roles.js'
import { ADMIN_PAGE_SIZE, STATUS_FILTERS } from '../../constants/admin.js'
import { profilePath } from '../../constants/users.js'
import Avatar from '../ui/Avatar.jsx'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import Pagination from '../ui/Pagination.jsx'
import Toast from '../ui/Toast.jsx'
import { RoleSelect, StatusButton, UserStatusBadge } from './AdminUserActions.jsx'

const dateFormat = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
const formatDate = (date) => dateFormat.format(new Date(date))

// Pide una página de usuarios cada vez que cambian los filtros o la página.
// Mientras llega la nueva se sigue mostrando la anterior (la tabla no "salta"); loading indica que se espera.
// updateUser reemplaza UNA fila con la versión que devolvió el backend (sin volver a pedir la tabla).
function useAdminUsers({ q, role, status, page }) {
  const [reloadKey, setReloadKey] = useState(0)
  const requestKey = JSON.stringify({ q, role, status, page, reloadKey })
  // key: de qué petición es lo guardado. Si no coincide con requestKey, la petición actual sigue en curso.
  const [loaded, setLoaded] = useState({ key: null, data: null, error: '' })

  useEffect(() => {
    const controller = new AbortController() // si los filtros cambian antes de que responda, se cancela
    adminApi.getUsers({ q, role, status, page, limit: ADMIN_PAGE_SIZE }, { signal: controller.signal }).then(
      (data) => setLoaded({ key: requestKey, data, error: '' }),
      (err) => {
        if (controller.signal.aborted) return // la canceló una petición más nueva
        setLoaded((prev) => ({ ...prev, key: requestKey, error: getErrorMessage(err) }))
      },
    )
    return () => controller.abort()
  }, [q, role, status, page, requestKey])

  const updateUser = useCallback((updated) => {
    setLoaded((prev) => ({
      ...prev,
      data: prev.data && { ...prev.data, users: prev.data.users.map((u) => (u.id === updated.id ? updated : u)) },
    }))
  }, [])

  const isCurrent = loaded.key === requestKey
  return {
    data: loaded.data,
    loading: !isCurrent,
    error: isCurrent ? loaded.error : '',
    retry: () => setReloadKey((key) => key + 1),
    updateUser,
  }
}

// Texto del diálogo de confirmación para cada acción pendiente
function getConfirmProps(pending) {
  const { user } = pending
  if (pending.type === 'role') {
    return {
      title: `¿Cambiar el rol de ${user.username} de ${user.role} a ${pending.role}?`,
      message: 'Sus permisos cambiarán de inmediato, aunque tenga la sesión abierta.',
      confirmLabel: 'Cambiar rol',
      loadingLabel: 'Cambiando...',
      danger: false,
    }
  }
  if (user.is_active) {
    return {
      title: `¿Suspender la cuenta de ${user.username}?`,
      message:
        'Se cerrará su sesión en todos sus dispositivos y no podrá volver a entrar. Sus publicaciones y comentarios dejarán de verse hasta que reactives la cuenta (no se borran).',
      confirmLabel: 'Suspender',
      loadingLabel: 'Suspendiendo...',
      danger: true,
    }
  }
  return {
    title: `¿Reactivar la cuenta de ${user.username}?`,
    message: 'Podrá iniciar sesión otra vez y sus publicaciones volverán a verse.',
    confirmLabel: 'Reactivar',
    loadingLabel: 'Reactivando...',
    danger: false,
  }
}

// Pestaña "Usuarios" del panel: búsqueda, filtros, tabla (tarjetas en celular), paginación y acciones.
function UsersTab() {
  const { user: me } = useAuth()
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const q = useDebounce(query.trim(), 300)

  // Si cambia la búsqueda (ya con debounce) se vuelve a la página 1 (ajuste durante el render, patrón de React)
  const [lastQ, setLastQ] = useState(q)
  if (lastQ !== q) {
    setLastQ(q)
    setPage(1)
  }

  const { data, loading, error, retry, updateUser } = useAdminUsers({ q, role, status, page })

  // Acción esperando confirmación: { type: 'role', user, role } | { type: 'status', user }
  const [pending, setPending] = useState(null)
  // Aviso flotante: { id, ok, text }. id nuevo en cada aviso para que su tiempo empiece de cero.
  const [toast, setToast] = useState(null)
  const closeToast = useCallback(() => setToast(null), [])
  const showToast = (ok, text) => setToast({ id: Date.now(), ok, text })

  // Los errores del backend (ej. "Debe existir al menos un administrador activo") salen en el Toast;
  // por eso aquí no se relanzan y el diálogo se cierra igual.
  const handleConfirm = async () => {
    const { user } = pending
    try {
      if (pending.type === 'role') {
        const updated = await adminApi.changeUserRole(user.id, pending.role)
        updateUser(updated)
        showToast(true, `${updated.username} ahora es ${updated.role}`)
      } else {
        const updated = await adminApi.setUserStatus(user.id, !user.is_active)
        updateUser(updated)
        showToast(true, updated.is_active ? `Se reactivó la cuenta de ${updated.username}` : `Se suspendió la cuenta de ${updated.username}`)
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
  })

  const users = data?.users ?? []
  const selectClass =
    'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none'

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Buscar por username o email</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por username o email"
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
            onChange={(event) => {
              setStatus(event.target.value)
              setPage(1)
            }}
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
      </div>

      {data && (
        <p className="text-sm text-gray-600" aria-live="polite">
          {data.total === 1 ? '1 usuario' : `${data.total} usuarios`}
          {loading && <span className="text-gray-400"> · Cargando...</span>}
        </p>
      )}

      {error && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm text-red-700">No se pudo cargar la lista de usuarios. {error}</p>
          <button
            type="button"
            onClick={retry}
            className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-100"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {!data && !error && <UsersSkeleton />}

      {data && !error && users.length === 0 && (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
          <UsersRound className="size-10 text-gray-400" aria-hidden="true" />
          <p className="mt-3 font-semibold text-gray-900">No se encontraron usuarios</p>
          <p className="mt-1 text-sm text-gray-500">Prueba con otra búsqueda o cambia los filtros.</p>
        </div>
      )}

      {data && !error && users.length > 0 && (
        // Mientras llega la página nueva, la actual se ve un poco más clara
        <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          {/* Escritorio: tabla */}
          <div className="hidden overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-xs font-semibold tracking-wide text-gray-500 uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3">Usuario</th>
                  <th scope="col" className="px-4 py-3">Email</th>
                  <th scope="col" className="px-4 py-3">Rol</th>
                  <th scope="col" className="px-4 py-3">Estado</th>
                  <th scope="col" className="px-4 py-3">Registro</th>
                  <th scope="col" className="px-4 py-3 text-right">Posts</th>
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

      {toast && (
        <Toast key={toast.id} onClose={closeToast}>
          {toast.ok ? (
            <CircleCheck className="size-5 shrink-0 text-green-600" aria-hidden="true" />
          ) : (
            <CircleAlert className="size-5 shrink-0 text-red-600" aria-hidden="true" />
          )}
          <span className="text-sm font-medium break-words text-gray-900">{toast.text}</span>
        </Toast>
      )}
    </div>
  )
}

function UserIdentity({ user }) {
  return (
    <Link to={profilePath(user.username)} className="flex min-w-0 items-center gap-3 hover:underline">
      <Avatar name={user.username} src={user.avatar_url} size="sm" />
      <span className="truncate font-medium text-gray-900">{user.username}</span>
    </Link>
  )
}

function UserRow({ user, isMe, onChangeRole, onToggleStatus }) {
  return (
    <tr className={isMe ? 'bg-primary-light/40' : undefined}>
      <td className="max-w-48 px-4 py-3">
        <UserIdentity user={user} />
      </td>
      <td className="max-w-56 truncate px-4 py-3 text-gray-600" title={user.email}>
        {user.email}
      </td>
      <td className="px-4 py-3">
        <RoleSelect user={user} disabled={isMe} onChange={onChangeRole} />
      </td>
      <td className="px-4 py-3">
        <UserStatusBadge isActive={user.is_active} />
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-gray-600">{formatDate(user.created_at)}</td>
      <td className="px-4 py-3 text-right text-gray-600 tabular-nums">{user.posts_count}</td>
      <td className="px-4 py-3">
        <StatusButton user={user} isMe={isMe} onClick={onToggleStatus} />
      </td>
    </tr>
  )
}

function UserCard({ user, isMe, onChangeRole, onToggleStatus }) {
  return (
    <li className={`rounded-xl border border-gray-200 p-4 shadow-sm ${isMe ? 'bg-primary-light/40' : 'bg-white'}`}>
      <div className="flex items-center justify-between gap-3">
        <UserIdentity user={user} />
        <UserStatusBadge isActive={user.is_active} />
      </div>
      <p className="mt-2 truncate text-sm text-gray-600" title={user.email}>
        {user.email}
      </p>
      <p className="mt-0.5 text-xs text-gray-500">
        Registro: {formatDate(user.created_at)} · {user.posts_count === 1 ? '1 publicación' : `${user.posts_count} publicaciones`}
      </p>
      <div className="mt-3 flex items-center gap-2">
        <div className="flex-1">
          <RoleSelect user={user} disabled={isMe} onChange={onChangeRole} />
        </div>
        <StatusButton user={user} isMe={isMe} onClick={onToggleStatus} />
      </div>
    </li>
  )
}

function UsersSkeleton() {
  return (
    <ul aria-hidden="true" className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white shadow-sm">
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
