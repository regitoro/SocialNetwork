import { ArrowUpRight, Minus } from 'lucide-react'

// Tarjeta de métrica (ver DESIGN.md → Panel de administración): etiqueta e ícono arriba, número grande y, abajo,
// la variación o un detalle.
// - icon: componente de lucide-react. tone: color del ícono ('primary' | 'green' | 'red' | 'amber').
// - trend (opcional): número de la variación (ej. nuevos en 7 días). > 0 → "↗ +N" en verde; 0 → "Sin cambios".
//   trendLabel: el periodo ("en 7 días").
// - detail (opcional): texto pequeño (si no hay trend).
// <StatCard icon={Users} label="Usuarios" value={120} trend={5} trendLabel="en 7 días" />
const TONES = {
  primary: 'border-blue-500/30 bg-blue-500/10 text-blue-700',
  green: 'border-green-500/30 bg-green-500/10 text-green-700',
  red: 'border-red-500/30 bg-red-500/10 text-red-700',
  amber: 'border-amber-500/30 bg-amber-500/10 text-amber-700',
}

const numberFormat = new Intl.NumberFormat('es-MX')

function StatCard({ icon: Icon, label, value, detail, trend, trendLabel, tone = 'primary' }) {
  return (
    <div className="flex flex-col rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-gray-500">{label}</p>
        {Icon && (
          <span className={`flex size-8 shrink-0 items-center justify-center rounded-[10px] border ${TONES[tone] ?? TONES.primary}`}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="mt-2 text-[26px] leading-none font-semibold tracking-title sm:text-[32px] text-gray-950 tabular-nums">{numberFormat.format(value)}</p>
      {trend !== undefined ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-gray-500">
          {trend > 0 ? (
            <span className="inline-flex items-center gap-0.5 font-semibold text-green-700">
              <ArrowUpRight className="size-3.5" aria-hidden="true" />+{numberFormat.format(trend)}
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5 font-medium text-gray-500">
              <Minus className="size-3.5" aria-hidden="true" />
              Sin cambios
            </span>
          )}
          {trendLabel}
        </p>
      ) : (
        detail && <p className="mt-3 text-xs text-gray-500">{detail}</p>
      )}
    </div>
  )
}

export default StatCard
