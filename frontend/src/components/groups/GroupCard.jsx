import { Link } from 'react-router-dom'
import { UsersRound } from 'lucide-react'
import { MEMBER_STATUS, groupPath, membersLabel } from '../../constants/groups.js'
import CountBadge from '../ui/CountBadge.jsx'
import { GroupPrivacyBadge, GroupTypeBadge } from './GroupBadges.jsx'
import GroupJoinButton from './GroupJoinButton.jsx'

// Un grupo en la lista de /equipos: nombre (enlace al grupo), descripción recortada, tipo, candado si es privado
// y número de miembros.
// - "Mis grupos" (showUnread): insignia con los mensajes sin leer del chat.
// - "Descubrir" (showJoin): botón para unirse, solicitar o cancelar la solicitud (GroupJoinButton).
// onChange({ group }): el grupo actualizado después de unirse o cancelar.
function GroupCard({ group, showUnread = false, showJoin = false, onChange }) {
  return (
    <article className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-surface p-4 shadow-sm sm:flex-row sm:items-center">
      <span className="hidden size-12 shrink-0 items-center justify-center rounded-xl bg-primary-light text-link sm:flex">
        <UsersRound className="size-6" aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <Link to={groupPath(group.id)} className="truncate font-semibold text-gray-900 hover:underline">
            {group.name}
          </Link>
          <GroupPrivacyBadge isPrivate={group.is_private} compact />
          {showUnread && (
            <CountBadge count={group.unread_count} label={`${group.unread_count} mensajes sin leer`} />
          )}
        </div>
        {group.description && <p className="mt-0.5 line-clamp-2 text-sm break-words text-gray-600">{group.description}</p>}
        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <GroupTypeBadge type={group.type} />
          <span>{membersLabel(group.members_count)}</span>
        </p>
      </div>

      {showJoin && (
        <div className="shrink-0">
          <GroupJoinButton group={group} onChange={onChange} />
          {group.my_status === MEMBER_STATUS.ACTIVE && (
            <Link
              to={groupPath(group.id)}
              className="rounded-lg border border-gray-300 px-4 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Ver grupo
            </Link>
          )}
        </div>
      )}
    </article>
  )
}

// Tarjeta de carga con la misma forma
export function GroupCardSkeleton() {
  return (
    <div className="flex animate-pulse gap-3 rounded-xl border border-gray-200 bg-surface p-4" aria-hidden="true">
      <div className="hidden size-12 rounded-xl bg-gray-200 sm:block" />
      <div className="flex-1 space-y-2">
        <div className="h-4 w-1/3 rounded bg-gray-200" />
        <div className="h-3 w-2/3 rounded bg-gray-200" />
        <div className="h-3 w-1/4 rounded bg-gray-200" />
      </div>
    </div>
  )
}

export default GroupCard
