import { useId, useRef, useState } from 'react'
import { useAuth } from '../../context/AuthContext.jsx'
import { getErrorMessage } from '../../api/axios.js'
import { useAutoResize } from '../../hooks/useAutoResize.js'
import { useLevels } from '../../hooks/useLevels.js'
import { MAX_POST_CONTENT } from '../../constants/posts.js'
import Avatar from '../Avatar.jsx'
import LevelSelect from './LevelSelect.jsx'

// Formulario de post. Sirve para crear (arriba del feed) y para editar (dentro de PostCard).
// - Crear: <PostComposer onSubmit={createPost} />
// - Editar: <PostComposer initialContent=".." initialLevel=".." onSubmit={..} onCancel={..} submitLabel="Guardar" />
// onSubmit recibe { content, level_id? } y puede ser async; si falla, el error se muestra aquí.
// Al crear, el nivel empieza en el nivel por defecto de tu rol (lo manda el backend en /posts/levels).
function PostComposer({
  onSubmit,
  onCancel,
  initialContent = '',
  initialLevel = null,
  submitLabel = 'Publicar',
  submittingLabel = 'Publicando...',
}) {
  const { user } = useAuth()
  const { levels, defaultLevel } = useLevels()
  const isEditing = Boolean(onCancel)

  const [content, setContent] = useState(initialContent)
  // null = "todavía no elegiste": se usa el nivel por defecto del rol
  const [chosenLevel, setChosenLevel] = useState(initialLevel)
  const levelName = chosenLevel ?? defaultLevel
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const textareaRef = useRef(null)
  const textareaId = useId()
  useAutoResize(textareaRef, content)

  const trimmed = content.trim()
  const unchanged = isEditing && trimmed === initialContent.trim() && levelName === initialLevel
  const canSubmit = trimmed.length > 0 && !unchanged && !submitting
  const nearLimit = content.length > MAX_POST_CONTENT * 0.9

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canSubmit) return

    setSubmitting(true)
    setError('')
    try {
      const level = levels.find((item) => item.name === levelName)
      // Al editar, el nivel solo se manda si cambió (así editar el texto de un post viejo no choca con
      // los permisos de nivel). Si los niveles no cargaron, el backend usa el nivel por defecto del rol.
      const sendLevel = level && (!isEditing || levelName !== initialLevel)
      await onSubmit({ content: trimmed, ...(sendLevel && { level_id: level.id }) })
      if (!isEditing) {
        setContent('')
        setChosenLevel(null) // vuelve al nivel por defecto del rol
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  // Ctrl/Cmd + Enter también publica
  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) handleSubmit(event)
  }

  const form = (
    <form onSubmit={handleSubmit} className="min-w-0 flex-1">
      <label htmlFor={textareaId} className="sr-only">
        {isEditing ? 'Editar publicación' : 'Escribe una publicación'}
      </label>
      <textarea
        id={textareaId}
        ref={textareaRef}
        rows={isEditing ? 3 : 2}
        value={content}
        onChange={(event) => setContent(event.target.value)}
        onKeyDown={handleKeyDown}
        maxLength={MAX_POST_CONTENT}
        autoFocus={isEditing}
        placeholder={isEditing ? '' : `¿Qué quieres compartir, ${user.username}?`}
        className="w-full resize-none rounded-lg border border-gray-200 px-3 py-2 text-gray-900 outline-none placeholder:text-gray-400 focus:border-primary focus:ring-2 focus:ring-primary/20"
      />

      {error && <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <LevelSelect value={levelName} onChange={setChosenLevel} disabled={submitting} />
        <span
          className={`ml-auto text-xs ${nearLimit ? 'font-semibold text-amber-600' : 'text-gray-400'}`}
          aria-live="polite"
        >
          {content.length}/{MAX_POST_CONTENT}
        </span>
        {isEditing && (
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-60"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={!canSubmit}
          className="rounded-lg bg-primary px-4 py-1.5 text-sm font-semibold text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? submittingLabel : submitLabel}
        </button>
      </div>
    </form>
  )

  // Al editar va dentro de la tarjeta del post; al crear lleva su propia tarjeta con avatar
  if (isEditing) return form

  return (
    <section className="flex gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <Avatar name={user.username} size="md" />
      {form}
    </section>
  )
}

export default PostComposer
