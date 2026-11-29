import { useId, useRef, useState } from 'react'
import { Info, Loader2, X } from 'lucide-react'
import * as groupsApi from '../../api/groups.js'
import { getErrorMessage } from '../../api/axios.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useAutoResize } from '../../hooks/useAutoResize.js'
import {
  CLASS_CREATOR_ROLES,
  DEFAULT_PRIVACY,
  GROUP_TYPES,
  GROUP_TYPE_OPTIONS,
  MAX_GROUP_DESCRIPTION,
  MAX_GROUP_NAME,
  MIN_GROUP_NAME,
  getGroupTypeOption,
} from '../../constants/groups.js'
import Modal from '../ui/Modal.jsx'
import Switch from '../ui/Switch.jsx'

const INPUT_CLASS =
  'w-full rounded-lg border border-line-strong px-3 py-2 text-gray-900 outline-none placeholder:text-gray-400 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:bg-gray-50'

// Modal para crear un grupo o editar uno (mismo formulario, como NoticeFormModal).
// - Crear:  <CreateGroupModal open onClose={..} onSaved={({ group, permissions }) => ..} />
//   Nombre, descripción, tipo (la opción "Clase" solo aparece para Docente y Administrador) y privacidad. Al
//   cambiar el tipo, la privacidad vuelve a su valor por defecto (Clase → privado, Trabajo → público).
// - Editar: <CreateGroupModal open group={group} onClose={..} onSaved={..} />  El tipo no se puede cambiar y solo se
//   manda lo que cambió.
function CreateGroupModal({ open, ...props }) {
  // Solo se monta abierto: así cada vez empieza con los datos actuales
  return open ? <GroupForm {...props} /> : null
}

function GroupForm({ group = null, onClose, onSaved }) {
  const { user } = useAuth()
  const isEditing = Boolean(group)
  const [name, setName] = useState(group?.name ?? '')
  const [description, setDescription] = useState(group?.description ?? '')
  const [type, setType] = useState(group?.type ?? GROUP_TYPES.WORK)
  const [isPrivate, setIsPrivate] = useState(group?.is_private ?? DEFAULT_PRIVACY[GROUP_TYPES.WORK])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const titleId = useId()
  const nameId = useId()
  const descriptionId = useId()
  const nameRef = useRef(null)
  const descriptionRef = useRef(null)
  useAutoResize(descriptionRef, description, 240)

  // Las opciones de tipo que puede elegir tu rol (el backend también lo valida)
  const typeOptions = GROUP_TYPE_OPTIONS.filter(
    (option) => option.value !== GROUP_TYPES.CLASS || CLASS_CREATOR_ROLES.includes(user.role),
  )

  const trimmedName = name.trim()
  const trimmedDescription = description.trim()
  const nameValid = trimmedName.length >= MIN_GROUP_NAME && trimmedName.length <= MAX_GROUP_NAME

  // Al editar solo se manda lo que cambió (el tipo nunca)
  const values = {}
  if (!isEditing || trimmedName !== group.name) values.name = trimmedName
  if (!isEditing || trimmedDescription !== (group.description ?? '')) values.description = trimmedDescription || null
  if (!isEditing || isPrivate !== group.is_private) values.is_private = isPrivate
  if (!isEditing) values.type = type
  const canSubmit = nameValid && Object.keys(values).length > 0 && !saving
  const becomesPublic = isEditing && group.is_private && !isPrivate

  const changeType = (value) => {
    setType(value)
    setIsPrivate(DEFAULT_PRIVACY[value])
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canSubmit) return
    setSaving(true)
    setError('')
    try {
      const result = isEditing ? await groupsApi.updateGroup(group.id, values) : await groupsApi.createGroup(values)
      onSaved(result)
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} closeDisabled={saving} labelledBy={titleId} initialFocusRef={nameRef}>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            {isEditing ? 'Configuración del grupo' : 'Crear grupo'}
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
        <fieldset disabled={saving} className="min-w-0 space-y-5">
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <label htmlFor={nameId} className="text-sm font-medium text-gray-700">
                Nombre
              </label>
              <span className="text-xs text-gray-400">
                {name.length}/{MAX_GROUP_NAME}
              </span>
            </div>
            <input
              id={nameId}
              ref={nameRef}
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={MAX_GROUP_NAME}
              placeholder="Ej. Proyecto final de Programación"
              className={INPUT_CLASS}
            />
            {trimmedName.length > 0 && trimmedName.length < MIN_GROUP_NAME && (
              <p className="mt-1 text-xs text-red-600">El nombre debe tener al menos {MIN_GROUP_NAME} caracteres.</p>
            )}
          </div>

          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <label htmlFor={descriptionId} className="text-sm font-medium text-gray-700">
                Descripción <span className="font-normal text-gray-400">(opcional)</span>
              </label>
              <span className="text-xs text-gray-400">
                {description.length}/{MAX_GROUP_DESCRIPTION}
              </span>
            </div>
            <textarea
              id={descriptionId}
              ref={descriptionRef}
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={MAX_GROUP_DESCRIPTION}
              placeholder="¿De qué trata el grupo?"
              className={`${INPUT_CLASS} resize-none`}
            />
          </div>

          {/* Tipo: al crear, botones de opción; al editar, solo se muestra (no se puede cambiar) */}
          <fieldset>
            <legend className="mb-1 text-sm font-medium text-gray-700">Tipo</legend>
            {isEditing ? (
              <p className="text-sm text-gray-600">
                {getGroupTypeOption(group.type).label} · El tipo no se puede cambiar después de crear el grupo.
              </p>
            ) : (
              <div className={`grid gap-2 ${typeOptions.length > 1 ? 'sm:grid-cols-2' : ''}`}>
                {typeOptions.map((option) => {
                  const selected = option.value === type
                  return (
                    <label
                      key={option.value}
                      className={`cursor-pointer rounded-lg border p-3 has-focus-visible:ring-2 has-focus-visible:ring-primary/40 ${
                        selected ? 'border-primary bg-primary-light/50' : 'border-line-strong hover:bg-white/[0.04]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="group-type"
                        value={option.value}
                        checked={selected}
                        onChange={() => changeType(option.value)}
                        className="sr-only"
                      />
                      <span className="block text-sm font-semibold text-gray-900">{option.label}</span>
                      <span className="mt-0.5 block text-xs text-gray-600">{option.description}</span>
                    </label>
                  )
                })}
              </div>
            )}
          </fieldset>

          <div className="space-y-2">
            <Switch
              label="Grupo privado"
              description={
                isPrivate
                  ? 'Las personas envían una solicitud y un admin del grupo la aprueba o la rechaza.'
                  : 'Cualquier persona puede unirse directamente.'
              }
              checked={isPrivate}
              onChange={setIsPrivate}
              disabled={saving}
            />
            <p className="flex items-start gap-2 rounded-lg bg-gray-50 p-2.5 text-xs text-gray-600">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              En los dos casos, solo los miembros ven las publicaciones, el chat y los eventos del grupo. El nombre y la
              descripción sí aparecen en la búsqueda.
            </p>
            {becomesPublic && (
              <p role="status" className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
                Las solicitudes pendientes se aprobarán automáticamente.
              </p>
            )}
          </div>
        </fieldset>
        </div>

        {error && <p className="mx-5 mb-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-700">{error}</p>}

        <footer className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-line-strong px-4 py-2 text-sm font-medium text-gray-700 hover:bg-white/[0.04] disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {isEditing ? (saving ? 'Guardando...' : 'Guardar') : saving ? 'Creando...' : 'Crear grupo'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}

export default CreateGroupModal
