import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, CalendarDays, Flag, Lock, Pencil, Mail } from 'lucide-react'
import { STAFF_ROLES } from '../../constants/roles.js'
import { REPORT_TARGETS } from '../../constants/reports.js'
import { formatMonthYear } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'
import Badge from '../ui/Badge.jsx'
import DropdownMenu from '../ui/DropdownMenu.jsx'
import ReportDialog from '../ui/ReportDialog.jsx'
import { buttonClasses } from '../ui/buttonStyles.js'
import FriendButton from './FriendButton.jsx'
import MessageButton from './MessageButton.jsx'
import { displayName } from '../../utils/username.js'

// Un dato del perfil (publicaciones, amigos): número grande y etiqueta. to (opcional): enlace.
function Stat({ value, label, to }) {
  const content = (
    <>
      <span className="block text-xl font-semibold tracking-title text-gray-950 tabular-nums">{value}</span>
      <span className="block text-xs text-gray-500">{label}</span>
    </>
  )
  const className = 'block rounded-[12px] border border-line bg-white/[0.02] px-3 py-2.5 text-left'
  return to ? (
    <Link to={to} className={`${className} transition-colors hover:bg-white/[0.05]`}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  )
}

// Tarjeta del perfil público (ver DESIGN.md → Perfil): avatar, nombre, @usuario, correo, rol (dorado si es personal
// de la institución), privacidad, acciones, bio, publicaciones, amigos y fecha de registro.
// Va en la columna izquierda en escritorio (fija al hacer scroll) y arriba en celular.
// profile: lo que devuelve GET /users/:username. onEdit: abre el modal (solo en tu perfil).
// onFriendshipChange(result): el botón de amistad avisa el nuevo estado que devolvió la API.
function ProfileHeader({ profile, onEdit, onFriendshipChange }) {
  const [reporting, setReporting] = useState(false)
  const isStaff = STAFF_ROLES.includes(profile.role)

  return (
    <section className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
      {/* Franja superior con el tinte del acento: da peso a la tarjeta sin un fondo de color grande */}
      <div className="h-20 border-b border-line accent-soft" aria-hidden="true" />

      <div className="px-5 pb-5">
        <div className="-mt-10 flex items-end justify-between gap-3">
          <span className="rounded-full ring-4 ring-surface">
            <Avatar name={profile.full_name || profile.username} src={profile.avatar_url} size="lg" />
          </span>
          {!profile.is_me && (
            <DropdownMenu
              label="Más opciones"
              buttonClassName="border border-line-strong rounded-[10px]! p-1.5"
              items={[{ label: 'Reportar usuario', icon: Flag, onClick: () => setReporting(true) }]}
            />
          )}
        </div>

        <h1 className="mt-3 text-2xl leading-tight font-semibold tracking-title break-words text-gray-950">{displayName(profile)}</h1>
        <p className="text-gray-500">@{profile.username}</p>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {isStaff ? (
            <Badge accent="gold" icon={BadgeCheck}>
              {profile.role}
            </Badge>
          ) : (
            <Badge tone="neutral">{profile.role}</Badge>
          )}
          {profile.is_private && (
            <Badge tone="neutral" icon={Lock}>
              Cuenta privada
            </Badge>
          )}
        </div>

        {profile.email && (
          <p className="mt-3 flex items-center gap-1.5 text-sm text-gray-600">
            <Mail className="size-4 shrink-0 text-gray-500" aria-hidden="true" />
            <a href={`mailto:${profile.email}`} className="min-w-0 break-all hover:underline">
              {profile.email}
            </a>
          </p>
        )}

        {profile.bio && <p className="mt-3 text-[15px] leading-relaxed break-words whitespace-pre-wrap text-gray-700">{profile.bio}</p>}

        <div className="mt-4 flex flex-wrap gap-2">
          {profile.is_me ? (
            <button type="button" onClick={onEdit} className={buttonClasses({ variant: 'secondary', size: 'sm', className: 'w-full' })}>
              <Pencil className="size-4" aria-hidden="true" />
              Editar perfil
            </button>
          ) : (
            <>
              <FriendButton
                userId={profile.id}
                name={displayName(profile)}
                status={profile.friendship_status}
                requestId={profile.request_id}
                onChange={onFriendshipChange}
              />
              {/* Solo si puedes escribirle (amigos o cuenta pública); el backend vuelve a validar */}
              {profile.can_message && <MessageButton userId={profile.id} />}
            </>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <Stat value={profile.posts_count} label={profile.posts_count === 1 ? 'Publicación' : 'Publicaciones'} />
          {/* En tu perfil, el contador lleva a tu lista de amigos */}
          <Stat
            value={profile.friends_count}
            label={profile.friends_count === 1 ? 'Amigo' : 'Amigos'}
            to={profile.is_me ? '/amigos' : undefined}
          />
        </div>

        <p className="mt-4 flex items-center gap-1.5 text-sm text-gray-500">
          <CalendarDays className="size-4" aria-hidden="true" />
          Se unió en {formatMonthYear(profile.created_at)}
        </p>
      </div>

      {!profile.is_me && (
        <ReportDialog
          open={reporting}
          targetType={REPORT_TARGETS.USER}
          targetId={profile.id}
          onClose={() => setReporting(false)}
        />
      )}
    </section>
  )
}

export default ProfileHeader
