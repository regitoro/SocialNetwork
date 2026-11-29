import { useCallback, useId, useState } from 'react'
import { Flag, X } from 'lucide-react'
import * as reportsApi from '../../api/reports.js'
import { getErrorMessage } from '../../api/axios.js'
import { CATEGORY_OPTIONS, MAX_REPORT_DETAILS, REPORT_TARGETS } from '../../constants/reports.js'
import FeedbackToast from './FeedbackToast.jsx'
import Modal from './Modal.jsx'

const TITLES = {
  [REPORT_TARGETS.POST]: 'Reportar publicación',
  [REPORT_TARGETS.COMMENT]: 'Reportar comentario',
  [REPORT_TARGETS.USER]: 'Reportar usuario',
  [REPORT_TARGETS.MESSAGE]: 'Reportar mensaje',
  [REPORT_TARGETS.GROUP_MESSAGE]: 'Reportar mensaje',
  [REPORT_TARGETS.MARKETPLACE_POST]: 'Reportar producto',
  [REPORT_TARGETS.MARKETPLACE_COMMENT]: 'Reportar pregunta',
}

// Diálogo reutilizable para reportar un post, comentario, usuario, mensaje, producto o pregunta del Marketplace.
// Siempre va montado (el padre solo cambia open): así el aviso de "Gracias..." sigue visible después de cerrar.
// <ReportDialog open={reporting} targetType={REPORT_TARGETS.POST} targetId={post.id} onClose={() => setReporting(false)} />
function ReportDialog({ open, targetType, targetId, onClose }) {
  const [toast, setToast] = useState(null) // { id, tone, text }
  const closeToast = useCallback(() => setToast(null), [])

  // Al enviarse (o si ya lo habías reportado) el diálogo se cierra y el resultado sale en el aviso
  const finish = (tone, text) => {
    setToast({ id: Date.now(), tone, text })
    onClose()
  }

  return (
    <>
      {open && <ReportForm targetType={targetType} targetId={targetId} onClose={onClose} onFinish={finish} />}
      {toast && <FeedbackToast key={toast.id} tone={toast.tone} text={toast.text} onClose={closeToast} />}
    </>
  )
}

// Solo se monta abierto: cada vez empieza sin categoría ni detalles
function ReportForm({ targetType, targetId, onClose, onFinish }) {
  const [category, setCategory] = useState('')
  const [details, setDetails] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()
  const detailsId = useId()

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!category || sending) return
    setSending(true)
    setError('')
    try {
      await reportsApi.createReport({ targetType, targetId, category, details: details.trim() })
      onFinish('success', 'Gracias. Revisaremos tu reporte.')
    } catch (err) {
      if (err.response?.status === 409) {
        onFinish('info', 'Ya reportaste este contenido')
        return
      }
      setError(getErrorMessage(err))
      setSending(false)
    }
  }

  return (
    <Modal open onClose={onClose} closeDisabled={sending} labelledBy={titleId}>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={titleId} className="flex items-center gap-2 text-lg font-semibold text-gray-900">
            <Flag className="size-5 text-red-600" aria-hidden="true" />
            {TITLES[targetType] ?? 'Reportar'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-gray-500 hover:bg-white/[0.06] disabled:opacity-50"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        {/* El scroll va en este div (no en el fieldset: Chrome no lo recorta bien dentro del modal) */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        <fieldset disabled={sending} className="min-w-0 space-y-5">
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-gray-700">¿Por qué lo reportas?</legend>
            <div className="space-y-2">
              {CATEGORY_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm ${
                    category === option.value
                      ? 'border-primary bg-primary-light text-gray-900'
                      : 'border-line text-gray-700 hover:bg-white/[0.04]'
                  }`}
                >
                  <input
                    type="radio"
                    name="category"
                    value={option.value}
                    checked={category === option.value}
                    onChange={() => setCategory(option.value)}
                    className="accent-primary"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <div className="mb-1 flex items-baseline justify-between">
              <label htmlFor={detailsId} className="text-sm font-medium text-gray-700">
                Detalles <span className="font-normal text-gray-400">(opcional)</span>
              </label>
              <span
                className={`text-xs ${details.length > MAX_REPORT_DETAILS * 0.9 ? 'font-semibold text-amber-600' : 'text-gray-400'}`}
              >
                {details.length}/{MAX_REPORT_DETAILS}
              </span>
            </div>
            <textarea
              id={detailsId}
              rows={3}
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              maxLength={MAX_REPORT_DETAILS}
              placeholder="Cuéntanos qué pasa (ayuda a revisarlo más rápido)"
              className="w-full resize-none rounded-lg border border-line-strong px-3 py-2 text-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
        </fieldset>
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            className="rounded-lg border border-line-strong px-4 py-2 text-sm font-medium text-gray-700 hover:bg-white/[0.04] disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!category || sending}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {sending ? 'Enviando...' : 'Enviar reporte'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}

export default ReportDialog
