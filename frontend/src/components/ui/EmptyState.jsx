// Estado vacío reutilizable (ver DESIGN.md → Estados vacíos): ícono grande en el color de la sección (--accent,
// o el de accent), un título que dice qué pasa y, si sirve, una acción para salir de ahí. Nunca una pantalla en blanco.
// <EmptyState icon={ShoppingBag} title="No hay productos con estos filtros" text="Prueba con otra categoría." action={<Button>...</Button>} />
function EmptyState({ icon: Icon, title, text, action, accent, className = '' }) {
  return (
    <div
      data-accent={accent}
      className={`flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center ${className}`}
    >
      {Icon && (
        <span className="flex size-14 items-center justify-center rounded-2xl border accent-soft accent-line accent-solid">
          <Icon className="size-7" strokeWidth={1.7} aria-hidden="true" />
        </span>
      )}
      <p className="mt-4 max-w-sm text-[15px] font-semibold tracking-title text-gray-900">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-gray-500">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export default EmptyState
