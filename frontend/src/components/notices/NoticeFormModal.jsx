import { useId, useRef, useState } from 'react'
import { BellRing, Loader2, X } from 'lucide-react'
import { getErrorMessage } from '../../api/axios.js'
import * as noticesApi from '../../api/notices.js'
import { useAutoResize } from '../../hooks/useAutoResize.js'
import {
  MAX_NOTICE_CONTENT,
  MAX_NOTICE_TITLE,
  MIN_NOTICE_TITLE,
  NOTICE_PRIORITIES,
  PRIORITY_OPTIONS,
} from '../../constants/notices.js'
import Modal from '../ui/Modal.jsx'
import { FORM_INPUT_CLASS } from '../ui/fieldStyles.js'

const INPUT_CLASS = FORM_INPUT_CLASS

// Modal para crear o editar una noticia (título, contenido y prioridad).
// - Crear:  <NoticeFormModal open onClose={..} onSaved={(notice) => ..} />
// - Editar: <NoticeFormModal open notice={notice} onClose={..} onSaved={..} />  (solo manda lo que cambió)
// Guarda con la API y avisa con onSaved(noticia del backend).
function NoticeFormModal({ open, ...props }) {
  // Solo se monta abierto: así cada vez empieza con los datos actuales
  return open ? <NoticeForm {...props} /> : null
}

function NoticeForm({ notice = null, onClose, onSaved }) {
  const isEditing = Boolean(notice)
  const [title, setTitle] = useState(notice?.title ?? '')
  const [content, setContent] = useState(notice?.content ?? '')
  const [priority, setPriority] = useState(notice?.priority ?? NOTICE_PRIORITIES.MEDIUM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const titleId = useId()
  const titleInputId = useId()
  const contentId = useId()
  const titleInputRef = useRef(null)
  const contentRef = useRef(null)
  useAutoResize(contentRef, content, 360)

  const trimmedTitle = title.trim()
  const trimmedContent = content.trim()
  const titleValid = trimmedTitle.length >= MIN_NOTICE_TITLE && trimmedTitle.length <= MAX_NOTICE_TITLE
  const contentValid = trimmedContent.length > 0 && trimmedContent.length <= MAX_NOTICE_CONTENT

  // Al editar solo se manda lo que cambió
  const changes = {}
  if (!isEditing || trimmedTitle !== notice.title) changes.title = trimmedTitle
  if (!isEditing || trimmedContent !== notice.content) changes.content = trimmedContent
  if (!isEditing || priority !== notice.priority) changes.priority = priority
  const hasChanges = Object.keys(changes).length > 0
  const canSubmit = titleValid && contentValid && hasChanges && !saving
  const willNotify = !isEditing && priority === NOTICE_PRIORITIES.HIGH

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canSubmit) return
    setSaving(true)
    setError('')
    try {
      const saved = isEditing ? await noticesApi.updateNotice(notice.id, changes) : await noticesApi.createNotice(changes)
      onSaved(saved)
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} closeDisabled={saving} labelledBy={titleId} initialFocusRef={titleInputRef}>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            {isEditing ? 'Editar noticia' : 'Nueva noticia'}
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
          {/* Título con contador */}
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <label htmlFor={titleInputId} className="text-sm font-medium text-gray-700">
                Título
              </label>
              <span className={`text-xs ${title.length > MAX_NOTICE_TITLE * 0.9 ? 'font-semibold text-amber-600' : 'text-gray-400'}`}>
                {title.length}/{MAX_NOTICE_TITLE}
              </span>
            </div>
            <input
              id={titleInputId}
              ref={titleInputRef}
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={MAX_NOTICE_TITLE}
              placeholder="Ej. Suspensión de clases el viernes"
              className={INPUT_CLASS}
            />
            {trimmedTitle.length > 0 && trimmedTitle.length < MIN_NOTICE_TITLE && (
              <p className="mt-1 text-xs text-red-600">El título debe tener al menos {MIN_NOTICE_TITLE} caracteres.</p>
            )}
          </div>

          {/* Contenido: crece con el texto */}
          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <label htmlFor={contentId} className="text-sm font-medium text-gray-700">
                Contenido
              </label>
              <span className={`text-xs ${content.length > MAX_NOTICE_CONTENT * 0.9 ? 'font-semibold text-amber-600' : 'text-gray-400'}`}>
                {content.length}/{MAX_NOTICE_CONTENT}
              </span>
            </div>
            <textarea
              id={contentId}
              ref={contentRef}
              rows={5}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              maxLength={MAX_NOTICE_CONTENT}
              placeholder="Escribe el aviso completo"
              className={`${INPUT_CLASS} resize-none`}
            />
          </div>

          {/* Prioridad: botones de opción */}
          <fieldset>
            <legend className="mb-1 text-sm font-medium text-gray-700">Prioridad</legend>
            <div className="grid grid-cols-3 gap-2">
              {PRIORITY_OPTIONS.map((option) => {
                const selected = option.value === priority
                return (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-center justify-center rounded-[var(--radius-control)] border px-3 py-2 transition-colors duration-150 text-sm font-medium has-focus-visible:ring-2 has-focus-visible:ring-primary/40 ${
                      selected ? option.badge : 'border-line-strong text-gray-600 hover:bg-white/[0.04]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="priority"
                      value={option.value}
                      checked={selected}
                      onChange={() => setPriority(option.value)}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                )
              })}
            </div>
            {willNotify && (
              <p role="status" className="mt-2 flex items-start gap-2 rounded-[var(--radius-control)] border border-red-500/25 bg-red-500/10 p-2.5 text-sm text-red-700">
                <BellRing className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                Se enviará una notificación a todos los usuarios.
              </p>
            )}
          </fieldset>

          {error && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-700">{error}</p>}
        </fieldset>
        </div>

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
            {saving ? 'Guardando...' : isEditing ? 'Guardar' : 'Publicar'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}

export default NoticeFormModal
