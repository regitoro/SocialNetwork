import SegmentedControl from './SegmentedControl.jsx'

// Fila de pestañas reutilizable (solo los botones; cada página decide qué contenido mostrar).
// Desde el rediseño es un SegmentedControl (píldora que se desliza); se mantiene esta API para no tocar las
// páginas que ya la usan (panel, amigos, grupos, calendario, marketplace, deportes).
// tabs: [{ id, label, icon?, badge? }]  (icon: componente de lucide-react; badge: nodo extra, ej. <CountBadge />)
// <Tabs tabs={TABS} active={tab} onChange={setTab} label="Secciones del panel" />
function Tabs({ tabs, active, onChange, label, className = 'mb-4' }) {
  return <SegmentedControl options={tabs} value={active} onChange={onChange} label={label} className={className} />
}

export default Tabs
