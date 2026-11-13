import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { getErrorMessage } from '../api/axios.js'
import * as usersApi from '../api/users.js'
import PageHeader from '../components/PageHeader.jsx'
import Avatar from '../components/Avatar.jsx'
import Switch from '../components/ui/Switch.jsx'

// Por ahora: datos básicos y privacidad de la cuenta.
function Profile() {
  const { user, updateUser } = useAuth()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const isPrivate = user.profile?.is_private ?? true

  // Se guarda en el backend y luego se actualiza el usuario de la sesión con lo que respondió
  const handlePrivacyChange = async (nextValue) => {
    setSaving(true)
    setError('')
    try {
      const updated = await usersApi.updatePrivacy(nextValue)
      updateUser(updated)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader title="Mi perfil" />

      <section className="flex items-center gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <Avatar name={user.username} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-gray-900">{user.username}</p>
          <p className="truncate text-sm text-gray-500">{user.email}</p>
          <span className="mt-1 inline-block rounded-full bg-primary-light px-2 py-0.5 text-xs font-medium text-primary">
            {user.role}
          </span>
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Privacidad</h2>
        <Switch
          label="Cuenta privada"
          description="Si tu cuenta es pública, todos en la plataforma podrán ver tus publicaciones de nivel Amigos, incluidas las anteriores."
          checked={isPrivate}
          onChange={handlePrivacyChange}
          disabled={saving}
        />
        <p className="mt-3 text-sm text-gray-500" aria-live="polite">
          {saving
            ? 'Guardando...'
            : isPrivate
              ? 'Tu cuenta es privada: tus publicaciones de nivel Amigos solo las ven tus amigos.'
              : 'Tu cuenta es pública.'}
        </p>
        {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      </section>
    </>
  )
}

export default Profile
