// Tarjeta con un número grande (estadísticas del panel).
// icon: componente de lucide-react. detail (opcional): texto pequeño debajo, ej. "+3 en los últimos 7 días".
// tone: color del icono ('primary' | 'green' | 'red' | 'amber').
// <StatCard icon={Users} label="Usuarios" value={120} detail="+5 esta semana" />
const TONES = {
  primary: 'bg-primary-light text-primary',
  green: 'bg-green-100 text-green-700',
  red: 'bg-red-100 text-red-700',
  amber: 'bg-amber-100 text-amber-700',
}

const numberFormat = new Intl.NumberFormat('es-MX')

function StatCard({ icon: Icon, label, value, detail, tone = 'primary' }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      {Icon && (
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${TONES[tone] ?? TONES.primary}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-sm text-gray-600">{label}</p>
        <p className="text-2xl font-bold text-gray-900 tabular-nums">{numberFormat.format(value)}</p>
        {detail && <p className="mt-0.5 text-xs text-gray-500">{detail}</p>}
      </div>
    </div>
  )
}

export default StatCard
