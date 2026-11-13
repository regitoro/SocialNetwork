import { BadgeCheck, CalendarDays, FileText, Lock, Pencil } from 'lucide-react'
import { STAFF_ROLES } from '../../constants/roles.js'
import { formatMonthYear } from '../../utils/timeAgo.js'
import Avatar from '../ui/Avatar.jsx'

// Encabezado del perfil público: avatar, username, rol, bio, fecha de registro y publicaciones.
// profile: lo que devuelve GET /users/:username. onEdit: abre el modal (solo en tu perfil).
function ProfileHeader({ profile, onEdit }) {
  const isStaff = STAFF_ROLES.includes(profile.role)
  const postsLabel = profile.posts_count === 1 ? 'publicación' : 'publicaciones'

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-left">
        <Avatar name={profile.username} src={profile.avatar_url} size="lg" />

        <div className="min-w-0 flex-1">
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold break-all text-gray-900">{profile.username}</h1>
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
              // TODO: botón de amistad (Agregar / Solicitud enviada / Amigos) en el paso Amistades
              <div className="hidden h-9 w-36 shrink-0 sm:block" aria-hidden="true" />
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
          </div>
        </div>
      </div>
    </section>
  )
}

export default ProfileHeader
