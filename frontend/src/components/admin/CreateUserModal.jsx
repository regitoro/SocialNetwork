import { useId, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import * as adminApi from '../../api/admin.js'
import { getErrorMessage } from '../../api/axios.js'
import { ROLES } from '../../constants/roles.js'
import { useAuthConfig } from '../../hooks/useAuthConfig.js'
import {
  MAX_USERNAME,
  compactErrors,
  emailDomainsHint,
  validateEmail,
  validateUsername,
} from '../../utils/validators.js'
import FormField from '../FormField.jsx'
import Modal from '../ui/Modal.jsx'
import { TempPasswordNotice } from './TempPassword.jsx'

// "Crear usuario" del panel: username, email y rol. El backend la crea YA aprobada con una contraseña temporal
// (debe cambiarla al entrar) y la devuelve una sola vez: al crearla, el modal la muestra para copiarla.
// - onCreated(user): para recargar la lista.
function CreateUserModal({ open, onClose, onCreated }) {
  const titleId = useId()
  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId}>
      {/* Se monta al abrir: cada vez empieza con el formulario vacío */}
      <CreateUserForm titleId={titleId} onClose={onClose} onCreated={onCreated} />
    </Modal>
  )
}

function CreateUserForm({ titleId, onClose, onCreated }) {
  const [form, setForm] = useState({ username: '', email: '', role: ROLES.ALUMNO })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState(null) // { user, temp_password } al crearlo
  const roleId = useId()
  const { allowedEmailDomains } = useAuthConfig() // solo correos institucionales (como en el registro)

  const handleChange = (event) => {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: null }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setServerError('')
    const newErrors = compactErrors({
      username: validateUsername(form.username),
      email: validateEmail(form.email, { allowedDomains: allowedEmailDomains }),
    })
    setErrors(newErrors)
    if (Object.keys(newErrors).length > 0) return

    setSaving(true)
    try {
      const created = await adminApi.createUser({ username: form.username.trim(), email: form.email.trim(), role: form.role })
      setResult(created)
      onCreated?.(created.user)
    } catch (err) {
      setServerError(getErrorMessage(err)) // ej. "El email ya está registrado"
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
        <h2 id={titleId} className="text-lg font-semibold text-gray-900">
          {result ? 'Usuario creado' : 'Crear usuario'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          aria-label="Cerrar"
          className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-50"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </header>

      {result ? (
        <div className="px-5 py-5">
          <TempPasswordNotice username={result.user.username} password={result.temp_password} />
          <button
            type="button"
            onClick={onClose}
            className="mt-5 w-full rounded-lg bg-primary py-2 text-sm font-semibold text-white hover:bg-primary-dark"
          >
            Listo
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="px-5 py-5">
          <p className="mb-4 text-sm text-gray-600">
            La cuenta queda aprobada con una contraseña temporal; al entrar, la persona tendrá que cambiarla.
          </p>
          {serverError && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{serverError}</p>}
          <fieldset disabled={saving}>
            <FormField
              label="Nombre de usuario"
              name="username"
              autoComplete="off"
              maxLength={MAX_USERNAME}
              value={form.username}
              onChange={handleChange}
              error={errors.username}
            />
            <FormField
              label="Email"
              name="email"
              type="email"
              autoComplete="off"
              value={form.email}
              onChange={handleChange}
              error={errors.email}
              hint={emailDomainsHint(allowedEmailDomains)}
            />
            <div className="mb-4">
              <label htmlFor={roleId} className="mb-1 block text-sm font-medium text-gray-700">
                Rol
              </label>
              <select
                id={roleId}
                name="role"
                value={form.role}
                onChange={handleChange}
                className="w-full rounded-lg border border-gray-300 bg-surface px-3 py-2 outline-none focus:ring-2 focus:ring-primary"
              >
                {Object.values(ROLES).map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
            >
              {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {saving ? 'Creando...' : 'Crear usuario'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

export default CreateUserModal
