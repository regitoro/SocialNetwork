import PageHeader from '../components/PageHeader.jsx'

// Solo la ve el rol Administrador (ver App.jsx).
// Página vacía por ahora: solo el encabezado.
function Admin() {
  return <PageHeader title="Panel de administración" description="Gestión de usuarios y contenido." />
}

export default Admin
