import { useEffect, useId, useRef, useState } from 'react'
import { Camera, CheckCircle2, KeyRound, Loader2, Trash2, Undo2, X, Lock } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { getErrorMessage } from '../../api/axios.js'
import * as usersApi from '../../api/users.js'
import { MAX_IMAGE_SIZE_MB } from '../../constants/posts.js'
import { MAX_BIO } from '../../constants/users.js'
import { compressImage } from '../../utils/compressImage.js'
import { IMAGE_ACCEPT, validateImageFile } from '../../utils/imageValidation.js'
import Avatar from '../ui/Avatar.jsx'
import Modal from '../ui/Modal.jsx'
import Switch from '../ui/Switch.jsx'
import ChangePasswordForm from './ChangePasswordForm.jsx'

// "AAAA-MM-DD" de hoy en hora local (para que el calendario no deje elegir fechas futuras)
function todayISO() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

// Modal para editar mi perfil: avatar (con vista previa), bio, fecha de nacimiento y privacidad.
// Nada se guarda hasta presionar "Guardar". Al guardar, actualiza el usuario en AuthContext
// (el Navbar cambia al instante) y avisa con onSaved(user).
function EditProfileModal({ open, ...props }) {
  // Solo se monta abierto: así cada vez empieza con los datos actuales del usuario
  return open ? <EditProfileForm {...props} /> : null
}

function EditProfileForm({ onClose, onSaved }) {
  const { user, updateUser } = useAuth()
  const initial = {
    bio: user.profile?.bio ?? '',
    birthdate: user.profile?.birthdate ?? '',
    isPrivate: user.profile?.is_private ?? true,
  }

  const [bio, setBio] = useState(initial.bio)
  const [birthdate, setBirthdate] = useState(initial.birthdate)
  const [isPrivate, setIsPrivate] = useState(initial.isPrivate)
  const [avatarFile, setAvatarFile] = useState(null) // foto nueva elegida (aún sin subir)
  const [previewUrl, setPreviewUrl] = useState(null) // URL temporal para verla antes de guardar
  const [removeAvatar, setRemoveAvatar] = useState(false) // quitar la foto actual al guardar
  const [fileError, setFileError] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // "Cambiar contraseña": el modal muestra el formulario en lugar del perfil (lo que llevabas editado se conserva)
  const [changingPassword, setChangingPassword] = useState(false)
  const [passwordChanged, setPasswordChanged] = useState(false)
  const passwordTitleId = useId()

  const fileInputRef = useRef(null)
  const titleId = useId()
  const bioId = useId()
  const birthdateId = useId()

  // Libera la URL temporal de la vista previa al cambiarla o al cerrar el modal
  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl])

  const avatarChanged = Boolean(avatarFile) || (removeAvatar && Boolean(user.avatar_url))
  const bioChanged = bio.trim() !== initial.bio
  const birthdateChanged = birthdate !== initial.birthdate
  const privacyChanged = isPrivate !== initial.isPrivate
  const hasChanges = avatarChanged || bioChanged || birthdateChanged || privacyChanged

  // Lo que se ve en el círculo: la foto nueva, nada (si la vas a quitar) o la actual
  const shownAvatar = previewUrl ?? (removeAvatar ? null : user.avatar_url)

  const handleFileChange = (event) => {
    const file = event.target.files[0]
    event.target.value = '' // permite volver a elegir el mismo archivo
    if (!file) return
    const problem = validateImageFile(file)
    if (problem) {
      setFileError(problem)
      return
    }
    setFileError('')
    setAvatarFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    setRemoveAvatar(false)
  }

  const handleRemovePhoto = () => {
    setFileError('')
    if (avatarFile) {
      // Había una foto nueva sin guardar: se descarta y se vuelve a la actual
      setAvatarFile(null)
      setPreviewUrl(null)
    } else {
      setRemoveAvatar(true)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!hasChanges || saving) return

    setSaving(true)
    setError('')
    let updated = null // el último usuario que devolvió el backend
    try {
      if (avatarFile) updated = await usersApi.setAvatar(await compressImage(avatarFile))
      else if (removeAvatar && user.avatar_url) updated = await usersApi.removeAvatar()

      const changes = {}
      if (bioChanged) changes.bio = bio.trim() || null
      if (birthdateChanged) changes.birthdate = birthdate || null
      if (Object.keys(changes).length > 0) updated = await usersApi.updateMe(changes)

      if (privacyChanged) updated = await usersApi.updatePrivacy(isPrivate)

      updateUser(updated)
      onSaved?.(updated)
      onClose()
    } catch (err) {
      // Si algo ya se guardó antes del error, la sesión se actualiza con eso
      if (updated) {
        updateUser(updated)
        onSaved?.(updated)
      }
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  if (changingPassword) {
    return (
      <Modal open onClose={() => setChangingPassword(false)} labelledBy={passwordTitleId}>
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={passwordTitleId} className="text-lg font-semibold text-gray-900">
            Cambiar contraseña
          </h2>
          <button
            type="button"
            onClick={() => setChangingPassword(false)}
            aria-label="Volver a editar perfil"
            className="rounded-full p-1.5 text-gray-500 hover:bg-white/[0.06]"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>
        <div className="overflow-y-auto px-5 py-5">
          <p className="mb-4 text-sm text-gray-600">Se cerrará tu sesión en tus otros dispositivos.</p>
          <ChangePasswordForm
            onDone={() => {
              setPasswordChanged(true)
              setChangingPassword(false)
            }}
          />
        </div>
      </Modal>
    )
  }

  return (
    <Modal open onClose={onClose} closeDisabled={saving} labelledBy={titleId}>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            Editar perfil
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-gray-500 hover:bg-white/[0.06] disabled:opacity-50"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        {/* El scroll va en este div (no en el fieldset: Chrome no lo recorta bien dentro del modal) */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        <fieldset disabled={saving} className="min-w-0 space-y-6">
          {/* Foto de perfil */}
          <section className="flex flex-col items-center gap-3 sm:flex-row sm:gap-5">
            <Avatar name={user.full_name || user.username} src={shownAvatar} size="lg" />
            <div className="flex flex-col items-center gap-2 sm:items-start">
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 rounded-lg border border-line-strong px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-white/[0.04]"
                >
                  <Camera className="size-4" aria-hidden="true" />
                  {user.avatar_url || avatarFile ? 'Cambiar foto' : 'Subir foto'}
                </button>
                {(avatarFile || (user.avatar_url && !removeAvatar)) && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-500/10"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    Quitar foto
                  </button>
                )}
                {removeAvatar && user.avatar_url && (
                  <button
                    type="button"
                    onClick={() => setRemoveAvatar(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-white/[0.06]"
                  >
                    <Undo2 className="size-4" aria-hidden="true" />
                    Deshacer
                  </button>
                )}
              </div>
              <p className="text-xs text-gray-500">
                {removeAvatar && user.avatar_url
                  ? 'La foto se quitará al guardar.'
                  : avatarFile
                    ? 'Vista previa: la foto se subirá al guardar.'
                    : `JPEG, PNG o WEBP, máximo ${MAX_IMAGE_SIZE_MB} MB.`}
              </p>
              {fileError && (
                <p role="alert" className="text-sm text-red-600">
                  {fileError}
                </p>
              )}
            </div>
            <input ref={fileInputRef} type="file" accept={IMAGE_ACCEPT} hidden onChange={handleFileChange} />
          </section>

          {/* Datos de identidad: solo lectura (solo un Administrador corrige el nombre; el usuario y el correo no cambian) */}
          <section aria-labelledby="identity-title" className="rounded-lg border border-line bg-gray-50 p-3">
            <h3 id="identity-title" className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-gray-900">
              <Lock className="size-3.5 text-gray-500" aria-hidden="true" />
              Datos de tu cuenta
            </h3>
            <dl className="grid gap-2 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-4">
              <dt className="text-gray-500">Nombre completo</dt>
              <dd className="min-w-0 truncate font-medium text-gray-900">{user.full_name}</dd>
              <dt className="text-gray-500">Usuario</dt>
              <dd className="min-w-0 truncate font-medium text-gray-900">@{user.username}</dd>
              <dt className="text-gray-500">Correo</dt>
              <dd className="min-w-0 truncate font-medium text-gray-900">{user.email}</dd>
            </dl>
            <p className="mt-2 text-xs text-gray-500">
              Estos datos no se pueden cambiar. Si tu nombre tiene un error, contacta a un administrador.
            </p>
          </section>

          {/* Bio */}
          <div>
            <div className="mb-1 flex items-baseline justify-between">
              <label htmlFor={bioId} className="text-sm font-medium text-gray-700">
                Bio
              </label>
              <span className={`text-xs ${bio.length > MAX_BIO * 0.9 ? 'font-semibold text-amber-600' : 'text-gray-400'}`}>
                {bio.length}/{MAX_BIO}
              </span>
            </div>
            <textarea
              id={bioId}
              rows={3}
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              maxLength={MAX_BIO}
              placeholder="Cuéntale a la comunidad sobre ti"
              className="w-full resize-none rounded-lg border border-line-strong px-3 py-2 text-gray-900 outline-none placeholder:text-gray-400 focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {/* Fecha de nacimiento */}
          <div>
            <label htmlFor={birthdateId} className="mb-1 block text-sm font-medium text-gray-700">
              Fecha de nacimiento
            </label>
            <input
              id={birthdateId}
              type="date"
              value={birthdate}
              max={todayISO()}
              onChange={(event) => setBirthdate(event.target.value)}
              className="w-full rounded-lg border border-line-strong px-3 py-2 text-gray-900 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 sm:w-auto"
            />
            <p className="mt-1 text-xs text-gray-500">Solo tú la ves.</p>
          </div>

          {/* Privacidad */}
          <div className="border-t border-line pt-5">
            <h3 className="mb-3 text-sm font-semibold text-gray-900">Privacidad</h3>
            <Switch
              label="Cuenta privada"
              description="Si tu cuenta es pública, todos en la plataforma podrán ver tus publicaciones de nivel Amigos, incluidas las anteriores."
              checked={isPrivate}
              onChange={setIsPrivate}
            />
          </div>

          {/* Seguridad */}
          <div className="border-t border-line pt-5">
            <h3 className="mb-3 text-sm font-semibold text-gray-900">Seguridad</h3>
            {passwordChanged && (
              <p role="status" className="mb-3 flex items-center gap-2 rounded-lg bg-green-50 p-3 text-sm text-green-800">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                Tu contraseña se cambió.
              </p>
            )}
            <button
              type="button"
              onClick={() => setChangingPassword(true)}
              className="flex items-center gap-2 rounded-lg border border-line-strong px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-white/[0.04]"
            >
              <KeyRound className="size-4" aria-hidden="true" />
              Cambiar contraseña
            </button>
          </div>

          {error && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-700">{error}</p>}
        </fieldset>
        </div>

        <footer className="flex justify-end gap-2 border-t border-line px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg px-4 py-2 text-sm font-medium text-gray-600 hover:bg-white/[0.06] disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!hasChanges || saving}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}

export default EditProfileModal
