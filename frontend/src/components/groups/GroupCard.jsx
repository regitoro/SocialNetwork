import { Link } from 'react-router-dom'
import { UsersRound } from 'lucide-react'
import { MEMBER_STATUS, groupAccent, groupInitials, groupPath, membersLabel } from '../../constants/groups.js'
import { buttonClasses } from '../ui/buttonStyles.js'
import CountBadge from '../ui/CountBadge.jsx'
import { GroupPrivacyBadge, GroupTypeBadge } from './GroupBadges.jsx'
import GroupJoinButton from './GroupJoinButton.jsx'

// Ícono de un grupo: sus iniciales sobre el tinte de su color de acento (groupAccent). size: md (tarjetas) | lg.
export function GroupAvatar({ group, size = 'md' }) {
  const accent = groupAccent(group.id)
  return (
    <span
      aria-hidden="true"
      style={{ '--accent': accent }}
      className={`flex shrink-0 items-center justify-center border font-semibold tracking-title accent-soft accent-line accent-text ${
        size === 'lg' ? 'size-16 rounded-[18px] text-xl' : 'size-11 rounded-[13px] text-sm'
      }`}
    >
      {groupInitials(group.name)}
    </span>
  )
}

// Un grupo en la cuadrícula de /equipos (ver DESIGN.md → Equipos): barra de su color arriba, ícono con iniciales,
// nombre (enlace al grupo), privacidad, descripción recortada, tipo y número de miembros.
// - "Mis grupos" (showUnread): insignia con los mensajes sin leer del chat.
// - "Descubrir" (showJoin): botón para unirse, solicitar o cancelar la solicitud (GroupJoinButton).
// onChange({ group }): el grupo actualizado después de unirse o cancelar.
function GroupCard({ group, showUnread = false, showJoin = false, onChange }) {
  const accent = groupAccent(group.id)
  return (
    <article
      style={{ '--accent': accent }}
      className="group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface p-5 transition-colors duration-200 hover:border-line-strong"
    >
      <span className="absolute inset-x-0 top-0 h-[3px] accent-fill opacity-80" aria-hidden="true" />

      <div className="flex items-start justify-between gap-3">
        <GroupAvatar group={group} />
        <div className="flex items-center gap-2">
          {showUnread && <CountBadge count={group.unread_count} label={`${group.unread_count} mensajes sin leer`} />}
          <GroupPrivacyBadge isPrivate={group.is_private} compact />
        </div>
      </div>

      <h2 className="mt-4 min-w-0 text-[17px] font-semibold tracking-title text-gray-950">
        {/* Sin botón de unirse, toda la tarjeta lleva al grupo (el enlace la cubre) */}
        <Link
          to={groupPath(group.id)}
          className={`block truncate hover:underline ${showJoin ? '' : 'after:absolute after:inset-0 after:rounded-[var(--radius-card)]'}`}
        >
          {group.name}
        </Link>
      </h2>
      <p className="mt-1 line-clamp-2 min-h-10 text-sm break-words text-gray-500">
        {group.description || 'Sin descripción'}
      </p>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
        <p className="flex items-center gap-2 text-xs text-gray-500">
          <GroupTypeBadge type={group.type} />
          <span className="flex items-center gap-1">
            <UsersRound className="size-3.5" aria-hidden="true" />
            {membersLabel(group.members_count)}
          </span>
        </p>
        {showJoin && (
          <div className="relative shrink-0">
            <GroupJoinButton group={group} onChange={onChange} />
            {group.my_status === MEMBER_STATUS.ACTIVE && (
              <Link to={groupPath(group.id)} className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
                Ver grupo
              </Link>
            )}
          </div>
        )}
      </div>
    </article>
  )
}

// Tarjeta de carga con la misma forma
export function GroupCardSkeleton() {
  return (
    <div className="animate-pulse rounded-[var(--radius-card)] border border-line bg-surface p-5" aria-hidden="true">
      <div className="size-11 rounded-[13px] bg-gray-200" />
      <div className="mt-4 h-4 w-1/2 rounded bg-gray-200" />
      <div className="mt-2 h-3 w-5/6 rounded bg-gray-200" />
      <div className="mt-6 h-3 w-1/3 rounded bg-gray-200" />
    </div>
  )
}

export default GroupCard
