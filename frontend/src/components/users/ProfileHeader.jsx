import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, CalendarDays, FileText, Flag, Lock, Pencil, UsersRound, Mail } from 'lucide-react'
import { STAFF_ROLES } from '../../constants/roles.js'
import { REPORT_TARGETS } from '../../constants/reports.js'
import { formatMonthYear } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'
import DropdownMenu from '../ui/DropdownMenu.jsx'
import ReportDialog from '../ui/ReportDialog.jsx'
import FriendButton from './FriendButton.jsx'
import MessageButton from './MessageButton.jsx'
import { displayName } from '../../utils/username.js'

// Encabezado del perfil público: avatar, username, rol, bio, fecha de registro y publicaciones.
// profile: lo que devuelve GET /users/:username. onEdit: abre el modal (solo en tu perfil).
// onFriendshipChange(result): el botón de amistad avisa el nuevo estado que devolvió la API.
function ProfileHeader({ profile, onEdit, onFriendshipChange }) {
  const [reporting, setReporting] = useState(false)
  const isStaff = STAFF_ROLES.includes(profile.role)
  const postsLabel = profile.posts_count === 1 ? 'publicación' : 'publicaciones'
  const friendsCount = (
    <>
      <strong className="font-semibold text-gray-900">{profile.friends_count}</strong>{' '}
      {profile.friends_count === 1 ? 'amigo' : 'amigos'}
    </>
  )

  return (
    <section className="rounded-xl border border-gray-200 bg-surface p-5 shadow-sm">
      <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-left">
        <Avatar name={profile.full_name || profile.username} src={profile.avatar_url} size="lg" />

        <div className="min-w-0 flex-1">
          {/* flex-wrap: si el nombre y los botones no caben juntos, los botones bajan (antes el nombre se partía
              palabra por palabra) */}
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
            <div className="min-w-0 sm:min-w-56 sm:flex-1">
              <h1 className="text-2xl font-bold break-words text-gray-900">{displayName(profile)}</h1>
              <p className="text-gray-500">@{profile.username}</p>
              {profile.email && (
                <p className="mt-0.5 flex items-center justify-center gap-1.5 text-sm text-gray-600 sm:justify-start">
                  <Mail className="size-4 shrink-0 text-gray-400" aria-hidden="true" />
                  <a href={`mailto:${profile.email}`} className="min-w-0 break-all hover:underline">
                    {profile.email}
                  </a>
                </p>
              )}
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                {isStaff ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-white">
                    <BadgeCheck className="size-3.5 text-accent" aria-hidden="true" />
                    {profile.role}
                  </span>
                ) : (
                  <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">
                    {profile.role}
                  </span>
                )}
                {profile.is_private && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                    <Lock className="size-3" aria-hidden="true" />
                    Cuenta privada
                  </span>
                )}
              </div>
            </div>

            {profile.is_me ? (
              <button
                type="button"
                onClick={onEdit}
                className="flex shrink-0 items-center gap-2 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <Pencil className="size-4" aria-hidden="true" />
                Editar perfil
              </button>
            ) : (
              <div className="flex shrink-0 flex-wrap items-start justify-center gap-2">
                <FriendButton
                  userId={profile.id}
                  name={displayName(profile)}
                  status={profile.friendship_status}
                  requestId={profile.request_id}
                  onChange={onFriendshipChange}
                />
                {/* Solo si puedes escribirle (amigos o cuenta pública); el backend vuelve a validar */}
                {profile.can_message && <MessageButton userId={profile.id} />}
                <DropdownMenu
                  label="Más opciones"
                  buttonClassName="border border-gray-300 rounded-lg! p-1.5"
                  items={[{ label: 'Reportar usuario', icon: Flag, onClick: () => setReporting(true) }]}
                />
              </div>
            )}
          </div>

          {profile.bio && <p className="mt-3 break-words whitespace-pre-wrap text-gray-700">{profile.bio}</p>}

          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-gray-500 sm:justify-start">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4" aria-hidden="true" />
              Se unió en {formatMonthYear(profile.created_at)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FileText className="size-4" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-gray-900">{profile.posts_count}</strong> {postsLabel}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <UsersRound className="size-4" aria-hidden="true" />
              {/* En tu perfil, el contador lleva a tu lista de amigos */}
              {profile.is_me ? (
                <Link to="/amigos" className="hover:underline">
                  {friendsCount}
                </Link>
              ) : (
                <span>{friendsCount}</span>
              )}
            </span>
          </div>
        </div>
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
