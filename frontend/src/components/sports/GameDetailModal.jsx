import { useEffect, useId, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import * as sportsApi from '../../api/sports.js'
import { getErrorMessage } from '../../api/axios.js'
import Modal from '../ui/Modal.jsx'
import GameCard from './GameCard.jsx'

// Detalle de un partido (GET /sports/games/:id), con la misma tarjeta de la lista (GameCard: equipos, fecha, horario,
// lugar con su icono, estado o marcador y descripción). Lo abre GamesTab con /deportes?partido=:id (gamePath), por
// ejemplo desde un bloque "Partido oficial" de la cuadrícula de canchas. Es de solo lectura: se edita desde la lista.
// <GameDetailModal gameId={id | null} onClose={..} />
function GameDetailModal({ gameId, onClose }) {
  const titleId = useId()
  const [loaded, setLoaded] = useState({ id: null, game: null, error: '' })

  useEffect(() => {
    if (!gameId) return undefined
    let cancelled = false
    sportsApi.getGame(gameId).then(
      (game) => !cancelled && setLoaded({ id: gameId, game, error: '' }),
      (err) => !cancelled && setLoaded({ id: gameId, game: null, error: getErrorMessage(err) }),
    )
    return () => {
      cancelled = true
    }
  }, [gameId])

  const ready = loaded.id === gameId
  return (
    <Modal open={Boolean(gameId)} onClose={onClose} labelledBy={titleId}>
      <div className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            Partido
          </h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full p-1.5 text-gray-500 hover:bg-white/[0.06]">
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto p-5">
          {!ready ? (
            <p role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-gray-500">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Cargando partido...
            </p>
          ) : loaded.game ? (
            <GameCard game={loaded.game} />
          ) : (
            <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-700">
              {loaded.error || 'Este partido no existe o fue eliminado.'}
            </p>
          )}
        </div>
      </div>
    </Modal>
  )
}

export default GameDetailModal
