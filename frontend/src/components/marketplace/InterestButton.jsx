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
        className="flex size-9 items-center justify-center rounded-full bg-white/90 shadow-sm backdrop-blur-sm hover:bg-white"
      >
        <Heart
          className={`size-5 transition-transform active:scale-125 ${liked ? 'fill-red-500 text-red-500' : 'text-neutral-700'}`}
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
      className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold ${
        liked ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100' : 'border-gray-300 text-gray-700 hover:bg-gray-50'
      }`}
    >
      <Heart className={`size-4 transition-transform active:scale-125 ${liked ? 'fill-current' : ''}`} aria-hidden="true" />
      {liked ? 'Guardado' : 'Me interesa'}
    </button>
  )
}

export default InterestButton
