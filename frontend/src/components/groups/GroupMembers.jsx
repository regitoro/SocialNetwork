import { useCallback, useEffect, useState } from 'react'
import { Check, Crown, Loader2, RefreshCw, ShieldCheck, ShieldOff, UserMinus, UserPlus, X } from 'lucide-react'
import * as groupsApi from '../../api/groups.js'
import { getErrorMessage } from '../../api/axios.js'
import { GROUP_ROLES, MEMBER_STATUS } from '../../constants/groups.js'
import { timeAgo } from '../../utils/timeAgo.js'
import UserSearch from '../layout/UserSearch.jsx'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import DropdownMenu from '../ui/DropdownMenu.jsx'
import FeedbackToast from '../ui/FeedbackToast.jsx'
import UserListItem from '../users/UserListItem.jsx'
import { displayName } from '../../utils/username.js'

// Textos del diálogo de confirmación de cada acción sobre un miembro
const CONFIRMS = {
  remove: (name) => ({
    title: `¿Expulsar a ${name}?`,
    message: 'Dejará de ver las publicaciones, el chat y los eventos del grupo.',
    confirmLabel: 'Expulsar',
    loadingLabel: 'Expulsando...',
  }),
  promote: (name) => ({
    title: `¿Hacer admin a ${name}?`,
    message: 'Podrá agregar y expulsar miembros, aprobar solicitudes y borrar publicaciones del grupo.',
    confirmLabel: 'Hacer admin',
    loadingLabel: 'Guardando...',
    danger: false,
  }),
  demote: (name) => ({
    title: `¿Quitarle el rol de admin a ${name}?`,
    message: 'Seguirá siendo miembro del grupo.',
    confirmLabel: 'Quitar admin',
    loadingLabel: 'Guardando...',
  }),
}

// Pestaña "Miembros" de un grupo. Todo lo que se muestra sale de permissions y de cada fila (can_remove,
// can_change_role), que calcula el backend con getGroupPermissions y canRemoveMember.
// - Lista de miembros con insignias "Admin principal" y "Admin".
// - Quien gestiona miembros: "Solicitudes pendientes" (Aprobar / Rechazar) y "Agregar miembro" (la misma búsqueda
//   del Navbar). En cada fila, las acciones permitidas (Expulsar, Hacer admin, Quitar admin) con confirmación.
// onMembersChange(): avisa que cambió el número de miembros (la página vuelve a pedir el grupo).
function GroupMembers({ groupId, permissions, onMembersChange }) {
  const canManage = permissions.can_manage_members
  const [members, setMembers] = useState([])
  const [requests, setRequests] = useState([])
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [busyId, setBusyId] = useState(null) // usuario con una acción en curso (aprobar, rechazar, agregar)
  const [confirm, setConfirm] = useState(null) // { kind, member }
  const [toast, setToast] = useState(null) // { id, tone, text }

  const notify = (tone, text) => setToast({ id: Date.now(), tone, text })
  const closeToast = useCallback(() => setToast(null), [])

  const load = useCallback(
    () =>
      Promise.all([
        groupsApi.getMembers(groupId, MEMBER_STATUS.ACTIVE),
        canManage ? groupsApi.getMembers(groupId, MEMBER_STATUS.PENDING) : [],
      ]),
    [groupId, canManage],
  )
  const apply = ([active, pending]) => {
    setMembers(active)
    setRequests(pending)
    setStatus('ready')
  }
  const fail = (err) => {
    setError(getErrorMessage(err))
    setStatus('error')
  }

  useEffect(() => {
    let cancelled = false
    load().then(
      (result) => !cancelled && apply(result),
      (err) => !cancelled && fail(err),
    )
    return () => {
      cancelled = true
    }
  }, [load])

  const retry = () => {
    setStatus('loading')
    load().then(apply, fail)
  }

  // Un miembro nuevo o actualizado: se reemplaza su fila (o se agrega) y sale de las solicitudes
  const upsertMember = (member) => {
    setMembers((prev) =>
      prev.some((m) => m.user.id === member.user.id)
        ? prev.map((m) => (m.user.id === member.user.id ? member : m))
        : [...prev, member],
    )
    setRequests((prev) => prev.filter((r) => r.user.id !== member.user.id))
  }

  const runRequestAction = async (userId, action) => {
    setBusyId(userId)
    try {
      await action()
    } catch (err) {
      notify('error', getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const approve = (request) =>
    runRequestAction(request.user.id, async () => {
      upsertMember(await groupsApi.approveRequest(groupId, request.user.id))
      onMembersChange()
      notify('success', `${displayName(request.user)} ahora es miembro del grupo`)
    })

  const reject = (request) =>
    runRequestAction(request.user.id, async () => {
      await groupsApi.removeMember(groupId, request.user.id)
      setRequests((prev) => prev.filter((r) => r.user.id !== request.user.id))
      notify('success', 'Solicitud rechazada')
    })

  const addMember = (user) =>
    runRequestAction(user.id, async () => {
      setAdding(false)
      upsertMember(await groupsApi.addMember(groupId, user.id))
      onMembersChange()
      notify('success', `${displayName(user)} se agregó al grupo`)
    })

  // Acción confirmada en el diálogo (si falla, ConfirmDialog muestra el error)
  const confirmAction = async () => {
    const { kind, member } = confirm
    if (kind === 'remove') {
      await groupsApi.removeMember(groupId, member.user.id)
      setMembers((prev) => prev.filter((m) => m.user.id !== member.user.id))
      onMembersChange()
    } else {
      const role = kind === 'promote' ? GROUP_ROLES.ADMIN : GROUP_ROLES.MEMBER
      upsertMember(await groupsApi.setMemberRole(groupId, member.user.id, role))
    }
  }

  if (status === 'loading') {
    return (
      <p className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500" aria-busy="true">
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        Cargando miembros...
      </p>
    )
  }

  if (status === 'error') {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-red-500/25 bg-surface p-6 text-center">
        <p className="text-sm text-red-700">No se pudieron cargar los miembros. {error}</p>
        <button
          type="button"
          onClick={retry}
          className="flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] bg-white/[0.06] px-3 text-[13px] font-semibold text-gray-900 transition-colors hover:bg-white/[0.1]"
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Reintentar
        </button>
      </div>
    )
  }

  const confirmProps = confirm ? CONFIRMS[confirm.kind](displayName(confirm.member.user)) : null

  return (
    <div className="space-y-6">
      {canManage && (
        <section>
          {adding ? (
            <div className="flex items-center gap-2">
              <UserSearch
                autoFocus
                placeholder="Busca a quién agregar..."
                onSelect={addMember}
                className="flex-1"
              />
              <button
                type="button"
                onClick={() => setAdding(false)}
                aria-label="Cerrar búsqueda"
                className="rounded-full p-2 text-gray-500 hover:bg-white/[0.06]"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:brightness-110"
            >
              <UserPlus className="size-4" aria-hidden="true" />
              Agregar miembro
            </button>
          )}
        </section>
      )}

      {canManage && requests.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-gray-900">Solicitudes pendientes ({requests.length})</h2>
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
            {requests.map((request) => (
              <UserListItem key={request.user.id} user={request.user} subtitle={timeAgo(request.created_at)} highlight>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => approve(request)}
                    disabled={busyId === request.user.id}
                    className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60"
                  >
                    <Check className="size-4" aria-hidden="true" />
                    Aprobar
                  </button>
                  <button
                    type="button"
                    onClick={() => reject(request)}
                    disabled={busyId === request.user.id}
                    className="flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-white/[0.04] disabled:opacity-60"
                  >
                    <X className="size-4" aria-hidden="true" />
                    Rechazar
                  </button>
                </div>
              </UserListItem>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold text-gray-900">Miembros ({members.length})</h2>
        {/* Sin overflow-hidden: recortaba el menú "⋯" del último miembro (Hacer admin, Expulsar) */}
        <ul className="divide-y divide-gray-100 rounded-[var(--radius-card)] border border-line bg-surface">
          {members.map((member) => (
            <UserListItem key={member.user.id} user={member.user}>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <MemberRoleBadge member={member} />
                <DropdownMenu
                  label={`Opciones de ${displayName(member.user)}`}
                  items={[
                    member.can_change_role &&
                      member.role === GROUP_ROLES.MEMBER && {
                        label: 'Hacer admin',
                        icon: ShieldCheck,
                        onClick: () => setConfirm({ kind: 'promote', member }),
                      },
                    member.can_change_role &&
                      member.role === GROUP_ROLES.ADMIN && {
                        label: 'Quitar admin',
                        icon: ShieldOff,
                        onClick: () => setConfirm({ kind: 'demote', member }),
                      },
                    member.can_remove && {
                      label: 'Expulsar',
                      icon: UserMinus,
                      onClick: () => setConfirm({ kind: 'remove', member }),
                      danger: true,
                    },
                  ]}
                />
              </div>
            </UserListItem>
          ))}
        </ul>
      </section>

      <ConfirmDialog open={confirm !== null} {...confirmProps} onConfirm={confirmAction} onClose={() => setConfirm(null)} />
      {toast && <FeedbackToast key={toast.id} tone={toast.tone} text={toast.text} onClose={closeToast} />}
    </div>
  )
}

// "Admin principal" (el creador) o "Admin"; los miembros normales no llevan insignia
function MemberRoleBadge({ member }) {
  if (member.is_owner) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
        <Crown className="size-3.5" aria-hidden="true" />
        Admin principal
      </span>
    )
  }
  if (member.role === GROUP_ROLES.ADMIN) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary-light px-2 py-0.5 text-xs font-semibold text-link">
        <ShieldCheck className="size-3.5" aria-hidden="true" />
        Admin
      </span>
    )
  }
  return null
}

export default GroupMembers
