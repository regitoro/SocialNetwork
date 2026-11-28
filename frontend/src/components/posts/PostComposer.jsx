import { useId, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { getErrorMessage } from '../../api/axios.js'
import { useAutoResize } from '../../hooks/useAutoResize.js'
import { useImageSelection } from '../../hooks/useImageSelection.js'
import { useLevels } from '../../hooks/useLevels.js'
import { MAX_POST_CONTENT, MAX_POST_IMAGES } from '../../constants/posts.js'
import Avatar from '../ui/Avatar.jsx'
import { buttonClasses } from '../ui/buttonStyles.js'
import LevelSelect from './LevelSelect.jsx'
import { ImagePicker, ImagePreviews } from './ImagePicker.jsx'
import { displayName } from '../../utils/username.js'

// Formulario de post. Sirve para crear (arriba del feed) y para editar (dentro de PostCard).
// - Crear: <PostComposer onSubmit={createPost} />  (con imágenes)
// - Editar: <PostComposer initialContent=".." initialLevel=".." hasImages onSubmit={..} onCancel={..} />
//   (las imágenes no se editan por ahora; hasImages permite dejar el texto vacío)
// onSubmit(data, { onUploadProgress }) puede ser async; si falla, el error se muestra aquí.
// data: { content, level_id?, files? }
// Al crear, el nivel empieza en el nivel por defecto de tu rol (lo manda el backend en /posts/levels).
// showLevel={false}: sin selector de nivel y sin mandar level_id (publicaciones de un grupo: lo ve el grupo).
// placeholder (opcional): texto de la caja al crear.
function PostComposer({
  onSubmit,
  onCancel,
  initialContent = '',
  initialLevel = null,
  hasImages = false,
  submitLabel = 'Publicar',
  submittingLabel = 'Publicando...',
  showLevel = true,
  placeholder,
}) {
  const { user } = useAuth()
  const { levels, defaultLevel } = useLevels()
  const isEditing = Boolean(onCancel)
  const selection = useImageSelection(MAX_POST_IMAGES) // solo se usa al crear

  const [content, setContent] = useState(initialContent)
  // null = "todavía no elegiste": se usa el nivel por defecto del rol
  const [chosenLevel, setChosenLevel] = useState(initialLevel)
  const levelName = chosenLevel ?? defaultLevel
  const [submitting, setSubmitting] = useState(false)
  const [preparing, setPreparing] = useState(false) // comprimiendo las imágenes antes de subirlas
  const [progress, setProgress] = useState(null) // % de subida de las imágenes
  const [error, setError] = useState('')

  const textareaRef = useRef(null)
  const textareaId = useId()
  useAutoResize(textareaRef, content)

  const trimmed = content.trim()
  // Igual que el backend: hace falta texto o al menos una imagen
  const willHaveImages = isEditing ? hasImages : selection.images.length > 0
  const hasSomething = trimmed.length > 0 || willHaveImages
  const unchanged = isEditing && trimmed === initialContent.trim() && (!showLevel || levelName === initialLevel)
  const canSubmit = hasSomething && !unchanged && !submitting
  const nearLimit = content.length > MAX_POST_CONTENT * 0.9

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canSubmit) return

    setSubmitting(true)
    setError('')
    try {
      // Las imágenes se comprimen antes de subirlas ("Preparando imágenes...")
      let files = []
      if (!isEditing && selection.images.length > 0) {
        setPreparing(true)
        files = await selection.prepareFiles()
        setPreparing(false)
      }
      const level = levels.find((item) => item.name === levelName)
      // Al editar, el nivel solo se manda si cambió (así editar el texto de un post viejo no choca con
      // los permisos de nivel). Si los niveles no cargaron, el backend usa el nivel por defecto del rol.
      const sendLevel = showLevel && level && (!isEditing || levelName !== initialLevel)
      const data = {
        content: trimmed,
        ...(sendLevel && { level_id: level.id }),
        ...(!isEditing && { files }),
      }
      const hasFiles = files.length > 0
      await onSubmit(data, {
        onUploadProgress: hasFiles
          ? (event) => event.total && setProgress(Math.round((event.loaded / event.total) * 100))
          : undefined,
      })
      if (!isEditing) {
        setContent('')
        setChosenLevel(null) // vuelve al nivel por defecto del rol
        selection.clear() // también libera las URLs de las miniaturas
      }
    } catch (err) {
      setError(getErrorMessage(err)) // las imágenes se quedan para poder reintentar
    } finally {
      setSubmitting(false)
      setPreparing(false)
      setProgress(null)
    }
  }

  // Ctrl/Cmd + Enter también publica
  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) handleSubmit(event)
  }

  // Mientras sube: "Subiendo 45%" si hay imágenes; si no, el texto normal
  const busyLabel = preparing
    ? 'Preparando imágenes...'
    : progress !== null && progress < 100
      ? `Subiendo ${progress}%`
      : submittingLabel

  const form = (
    <form onSubmit={handleSubmit} className="min-w-0 flex-1" aria-busy={submitting}>
      {/* fieldset disabled deshabilita TODO el composer mientras se publica */}
      <fieldset disabled={submitting} className="min-w-0">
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
          placeholder={
            isEditing
              ? hasImages
                ? 'Texto de la publicación (opcional)'
                : ''
              : (placeholder ?? `¿Qué quieres compartir, ${displayName(user)}?`)
          }
          // Al crear: sin caja (el texto se escribe directo en la card); al editar, un campo normal
          className={`w-full resize-none text-[15px] leading-relaxed text-gray-900 outline-none placeholder:text-gray-500 disabled:text-gray-500 ${
            isEditing
              ? 'rounded-[var(--radius-control)] border border-line-strong bg-white/[0.03] px-3 py-2 focus:border-primary/60 focus:ring-4 focus:ring-primary/15'
              : 'min-h-12 bg-transparent px-0 pt-2'
          }`}
        />

        {!isEditing && <ImagePreviews selection={selection} disabled={submitting} />}

        {error && (
          <p className="mt-2 rounded-[var(--radius-control)] border border-red-500/30 bg-red-500/10 p-2.5 text-sm text-red-700">{error}</p>
        )}

        <div className={`flex flex-wrap items-center gap-2 ${isEditing ? 'mt-2' : 'mt-3 border-t border-line pt-3'}`}>
          {!isEditing && <ImagePicker selection={selection} max={MAX_POST_IMAGES} disabled={submitting} />}
          {showLevel && <LevelSelect value={levelName} onChange={setChosenLevel} disabled={submitting} />}
          <span
            className={`ml-auto text-xs ${nearLimit ? 'font-semibold text-amber-600' : 'text-gray-400'}`}
            aria-live="polite"
          >
            {content.length}/{MAX_POST_CONTENT}
          </span>
          {isEditing && (
            <button type="button" onClick={onCancel} className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
              Cancelar
            </button>
          )}
          <button type="submit" disabled={!canSubmit} className={buttonClasses({ size: 'sm', className: 'rounded-full px-4' })}>
            {submitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {submitting ? busyLabel : submitLabel}
          </button>
        </div>
      </fieldset>
    </form>
  )

  // Al editar va dentro de la tarjeta del post; al crear lleva su propia tarjeta con avatar
  if (isEditing) return form

  return (
    <section className="flex gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:p-5">
      <Avatar name={user.full_name || user.username} src={user.avatar_url} size="md" />
      {form}
    </section>
  )
}

export default PostComposer
