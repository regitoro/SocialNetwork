import { useId, useRef, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import * as sportsApi from '../../api/sports.js'
import { getErrorMessage } from '../../api/axios.js'
import { GAME_STATUS, MAX_SCORE } from '../../constants/sports.js'
import Modal from '../ui/Modal.jsx'
import { INPUT_CLASS, PRIMARY_BUTTON, SECONDARY_BUTTON } from './styles.js'

// "Cargar resultado" de un partido (Administrador y Administrativo): el marcador de los dos equipos.
// Al guardar, el partido queda Terminado (status finished) y pasa a "Resultados".
// <GameResultModal open game={game} onClose={..} onSaved={(game) => ..} />
function GameResultModal({ open, ...props }) {
  return open ? <ResultForm {...props} /> : null
}

const isScore = (value) => /^\d+$/.test(value) && Number(value) <= MAX_SCORE

function ResultForm({ game, onClose, onSaved }) {
  const [home, setHome] = useState(game.home_score === null ? '' : String(game.home_score))
  const [away, setAway] = useState(game.away_score === null ? '' : String(game.away_score))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const titleId = useId()
  const homeId = useId()
  const awayId = useId()
  const homeRef = useRef(null)

  const canSubmit = isScore(home) && isScore(away) && !saving

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canSubmit) return
    setSaving(true)
    setError('')
    try {
      const saved = await sportsApi.updateGame(game.id, {
        status: GAME_STATUS.FINISHED,
        home_score: Number(home),
        away_score: Number(away),
      })
      onSaved(saved)
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  const scoreInput = (id, value, setValue, ref) => (
    <input
      id={id}
      ref={ref}
      type="number"
      inputMode="numeric"
      min={0}
      max={MAX_SCORE}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      className={`${INPUT_CLASS} text-center text-2xl font-bold`}
    />
  )

  return (
    <Modal open onClose={onClose} closeDisabled={saving} size="sm" labelledBy={titleId} initialFocusRef={homeRef}>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            Cargar resultado
          </h2>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Cerrar" className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-50">
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>
        <fieldset disabled={saving} className="px-5 py-5">
          <p className="mb-4 text-sm text-gray-600">{game.title}</p>
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
            <div>
              <label htmlFor={homeId} className="mb-1 block truncate text-center text-sm font-medium text-gray-700">
                {game.home_team}
              </label>
              {scoreInput(homeId, home, setHome, homeRef)}
            </div>
            <span className="pb-2 text-2xl font-bold text-gray-400">–</span>
            <div>
              <label htmlFor={awayId} className="mb-1 block truncate text-center text-sm font-medium text-gray-700">
                {game.away_team}
              </label>
              {scoreInput(awayId, away, setAway)}
            </div>
          </div>
        </fieldset>
        {error && <p className="mx-5 mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <footer className="flex flex-col-reverse gap-2 border-t border-gray-100 px-5 py-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={saving} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="submit" disabled={!canSubmit} className={PRIMARY_BUTTON}>
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {saving ? 'Guardando...' : 'Guardar resultado'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}

export default GameResultModal
