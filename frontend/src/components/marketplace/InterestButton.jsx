import { useRef } from 'react'
import { Heart } from 'lucide-react'
import * as marketplaceApi from '../../api/marketplace.js'

// Corazón "Me interesa" (guarda el producto en "Guardados"). Optimista, como el like de los posts: se pinta el
// cambio al instante y luego se confirma con el servidor (o se revierte si falla).
// No se muestra en tus propios productos: quien lo usa decide si pintarlo.
// - product: { id, liked_by_me, likes_count }
// - onChange({ liked_by_me, likes_count }): el padre guarda el cambio (la tarjeta en la cuadrícula o el detalle).
// - variant: 'overlay' = solo el icono, en la esquina de la imagen de la tarjeta; 'full' = botón con texto (detalle).
function InterestButton({ product, onChange, variant = 'overlay' }) {
  const requestRef = useRef(0) // número de la última petición (para ignorar respuestas viejas con clics rápidos)
  const liked = product.liked_by_me

  const toggle = async () => {
    const requestId = ++requestRef.current
    const before = { liked_by_me: product.liked_by_me, likes_count: product.likes_count }
    onChange({ liked_by_me: !liked, likes_count: product.likes_count + (liked ? -1 : 1) })
    try {
      const result = await marketplaceApi.toggleLike(product.id)
      // El servidor manda el valor real (por si otros también lo guardaron mientras tanto)
      if (requestRef.current === requestId) onChange({ liked_by_me: result.liked, likes_count: result.likes_count })
    } catch {
      if (requestRef.current === requestId) onChange(before)
    }
  }

  const label = liked ? 'Quitar de guardados' : 'Me interesa'

  if (variant === 'overlay') {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={liked}
        aria-label={label}
        title={label}
        className="flex size-9 items-center justify-center rounded-full border border-white/15 bg-black/55 backdrop-blur-md transition-colors duration-150 hover:bg-black/70"
      >
        <Heart
          className={`size-[18px] transition-transform active:scale-125 ${liked ? 'fill-red-500 text-red-500' : 'text-white'}`}
          aria-hidden="true"
        />
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={liked}
      className={`flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] border px-4 text-sm font-semibold transition-colors duration-150 active:scale-[0.98] ${
        liked ? 'border-red-500/30 bg-red-500/10 text-red-700 hover:bg-red-500/15' : 'border-line-strong bg-white/[0.04] text-gray-800 hover:bg-white/[0.08]'
      }`}
    >
      <Heart className={`size-4 transition-transform active:scale-125 ${liked ? 'fill-current' : ''}`} aria-hidden="true" />
      {liked ? 'Guardado' : 'Me interesa'}
    </button>
  )
}

export default InterestButton
