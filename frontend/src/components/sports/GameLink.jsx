import { Link } from 'react-router-dom'
import { Trophy } from 'lucide-react'
import { gamePath } from '../../constants/sports.js'

// "🏆 Partido oficial: {título}" con enlace al partido (/deportes?partido=:id). Para los apartados automáticos de los
// partidos (reservation.game o block.game = { id, title }) en las listas, el detalle y el modal de la cuadrícula.
// onNavigate (opcional): p. ej. cerrar el modal donde está. relative z-10: queda encima del botón que cubre la fila.
function GameLink({ game, onNavigate, className = '' }) {
  return (
    <Link
      to={gamePath(game.id)}
      onClick={onNavigate}
      className={`relative z-10 inline-flex items-center gap-1.5 font-medium text-link hover:underline ${className}`}
    >
      <Trophy className="size-4 shrink-0" aria-hidden="true" />
      <span className="break-words">Partido oficial: {game.title}</span>
    </Link>
  )
}

export default GameLink
