import { useCallback, useEffect, useState } from 'react'
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import * as calendarApi from '../../api/calendar.js'
import { getErrorMessage } from '../../api/axios.js'
import { MAX_CATEGORY_NAME } from '../../constants/calendar.js'
import { useCalendarColors } from '../../hooks/useCalendarColors.js'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import FeedbackToast from '../ui/FeedbackToast.jsx'
import ColorPicker from './ColorPicker.jsx'
import { FORM_INPUT_CLASS } from '../ui/fieldStyles.js'

// Campo de la fila de categoría: el estilo compartido, ocupando el espacio que quede
const INPUT_CLASS = `${FORM_INPUT_CLASS} min-w-0 flex-1 text-sm`

// Pestaña "Categorías" de /calendario (solo Administrativo y Administrador; el backend también lo valida):
// lista con selector de color (solo los de category_colors) para crear, editar y borrar. Borrar deja sus eventos sin categoría.
// onChanged(): algo cambió (los colores del calendario pueden cambiar).
function CategoriesTab({ onChanged }) {
  const [categories, setCategories] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [toDelete, setToDelete] = useState(null)
  const [toast, setToast] = useState(null)

  const notify = (tone, text) => setToast({ id: Date.now(), tone, text })
  const closeToast = useCallback(() => setToast(null), [])

  useEffect(() => {
    calendarApi.getCategories().then(
      (list) => {
        setCategories(list)
        setStatus('ready')
      },
      (err) => {
        setError(getErrorMessage(err))
        setStatus('error')
      },
    )
  }, [])

  // Crear o guardar: la lista queda en orden alfabético, como la manda el backend
  const upsert = (category) =>
    setCategories((prev) =>
      [...prev.filter((c) => c.id !== category.id), category].sort((a, b) => a.name.localeCompare(b.name, 'es')),
    )

  const create = async (values) => {
    upsert(await calendarApi.createCategory(values))
    notify('success', 'Categoría creada')
    onChanged?.()
  }

  const save = async (id, changes) => {
    upsert(await calendarApi.updateCategory(id, changes))
    notify('success', 'Categoría guardada')
    onChanged?.()
  }

  const confirmDelete = async () => {
    await calendarApi.deleteCategory(toDelete.id)
    setCategories((prev) => prev.filter((c) => c.id !== toDelete.id))
    notify('success', 'Categoría eliminada')
    onChanged?.()
  }

  if (status === 'loading') {
    return (
      <p className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500">
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        Cargando categorías...
      </p>
    )
  }
  if (status === 'error') return <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-700">{error}</p>

  return (
    <div className="max-w-xl space-y-4">
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
        <h2 className="mb-2 text-sm font-semibold text-gray-900">Nueva categoría</h2>
        <CategoryForm submitLabel="Crear" icon={Plus} onSubmit={create} resetAfter />
      </section>

      <ul className="divide-y divide-gray-100 overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
        {categories.map((category) => (
          <CategoryRow key={category.id} category={category} onSave={save} onDelete={() => setToDelete(category)} />
        ))}
      </ul>

      <ConfirmDialog
        open={toDelete !== null}
        title={`¿Eliminar la categoría ${toDelete?.name ?? ''}?`}
        message="Sus eventos no se borran: quedarán sin categoría."
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      />
      {toast && <FeedbackToast key={toast.id} tone={toast.tone} text={toast.text} onClose={closeToast} />}
    </div>
  )
}

// Una categoría: nombre y color; "Editar" la convierte en formulario
function CategoryRow({ category, onSave, onDelete }) {
  const [editing, setEditing] = useState(false)

  if (editing) {
    return (
      <li className="p-3">
        <CategoryForm
          initial={category}
          submitLabel="Guardar"
          onSubmit={async (values) => {
            const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== category[key]))
            if (Object.keys(changes).length > 0) await onSave(category.id, changes)
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      </li>
    )
  }

  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className="size-5 shrink-0 rounded-full ring-1 ring-black/10" style={{ backgroundColor: category.color }} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate font-medium text-gray-900">{category.name}</span>
      <span className="hidden text-xs text-gray-400 sm:inline">{category.color}</span>
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={`Editar ${category.name}`}
        className="rounded-lg p-2 text-gray-500 hover:bg-white/[0.06] hover:text-gray-900"
      >
        <Pencil className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Eliminar ${category.name}`}
        className="rounded-lg p-2 text-gray-500 hover:bg-red-500/10 hover:text-red-600"
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </button>
    </li>
  )
}

// Nombre + selector de color (círculos de category_colors). onSubmit({ name, color }) puede lanzar: el error se
// muestra aquí.
function CategoryForm({ initial, submitLabel, icon: Icon, onSubmit, onCancel, resetAfter = false }) {
  const { colors, error: colorsError } = useCalendarColors()
  const [name, setName] = useState(initial?.name ?? '')
  const [pickedColor, setPickedColor] = useState(initial?.color ?? null) // null = el predeterminado
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const trimmed = name.trim()
  const color = pickedColor ?? colors?.default_category_color ?? null

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (trimmed.length < 2 || !color || saving) return
    setSaving(true)
    setError('')
    try {
      await onSubmit({ name: trimmed, color })
      if (resetAfter) {
        setName('')
        setPickedColor(null)
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <fieldset disabled={saving} className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={MAX_CATEGORY_NAME}
          placeholder="Nombre de la categoría"
          aria-label="Nombre de la categoría"
          className={INPUT_CLASS}
        />
        <button
          type="submit"
          disabled={trimmed.length < 2 || !color}
          className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
        >
          {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : Icon && <Icon className="size-4" aria-hidden="true" />}
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-white/[0.06]">
            Cancelar
          </button>
        )}
        <div className="w-full pt-1">
          <ColorPicker
            label="Color de la categoría"
            colors={colors?.category_colors}
            names={colors?.names}
            value={color}
            onChange={setPickedColor}
            error={colorsError}
          />
        </div>
      </fieldset>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </form>
  )
}

export default CategoriesTab
