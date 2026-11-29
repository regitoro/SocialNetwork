import { useId, useRef, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import * as adminApi from '../../api/admin.js'
import { getErrorMessage } from '../../api/axios.js'
import { MAX_FULL_NAME, normalizeFullName, validateFullName } from '../../utils/validators.js'
import FormField from '../FormField.jsx'
import Modal from '../ui/Modal.jsx'

// "Corregir nombre" del panel (solo Administrador): corrige errores de escritura en el nombre completo
// (PATCH /admin/users/:id/name). El usuario y el correo no cambian nunca. Con la misma regla del backend
// (validateFullName) antes de enviar.
// <RenameUserModal user={user | null} onClose={..} onSaved={(updated) => ..} />
function RenameUserModal({ user, onClose, onSaved }) {
  const titleId = useId()
  return (
    <Modal open={Boolean(user)} onClose={onClose} labelledBy={titleId} size="sm">
      {user && <RenameForm key={user.id} user={user} titleId={titleId} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  )
}

function RenameForm({ user, titleId, onClose, onSaved }) {
  const [value, setValue] = useState(user.full_name ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const inputRef = useRef(null)
  const unchanged = normalizeFullName(value) === user.full_name

  const handleSubmit = async (event) => {
    event.preventDefault()
    const problem = validateFullName(value)
    if (problem) {
      setError(problem)
      inputRef.current?.focus()
      return
    }
    setSaving(true)
    setError('')
    try {
      const updated = await adminApi.renameUser(user.id, normalizeFullName(value))
      onSaved(updated)
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            Corregir nombre
          </h2>
          <p className="truncate text-sm text-gray-500">
            @{user.username} · {user.email}
          </p>
        </div>
        <button type="button" onClick={onClose} disabled={saving} aria-label="Cerrar" className="rounded-full p-1.5 text-gray-500 hover:bg-white/[0.06] disabled:opacity-50">
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <fieldset disabled={saving}>
        <FormField
          ref={inputRef}
          label="Nombre completo"
          name="full_name"
          autoComplete="off"
          maxLength={MAX_FULL_NAME}
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setError('')
          }}
          error={error}
          hint="Solo para corregir errores de escritura. El usuario y el correo no cambian."
        />
      </fieldset>
      <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} disabled={saving} className="rounded-lg border border-line-strong px-4 py-2 text-sm font-medium text-gray-700 hover:bg-white/[0.04] disabled:opacity-60">
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving || unchanged}
          className="flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60"
        >
          {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {saving ? 'Guardando...' : 'Guardar'}
        </button>
      </div>
    </form>
  )
}

export default RenameUserModal
