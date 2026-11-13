// Mismos nombres exactos que en el backend (backend/src/libs/roles.js).
// Úsalos siempre desde aquí, nunca escritos a mano.
export const ROLES = Object.freeze({
  ALUMNO: 'Alumno',
  DOCENTE: 'Docente',
  ADMINISTRATIVO: 'Administrativo',
  ADMINISTRADOR: 'Administrador',
})

// Personal de la institución: su rol se muestra con insignia en el perfil (solo visual)
export const STAFF_ROLES = Object.freeze([ROLES.ADMINISTRADOR, ROLES.ADMINISTRATIVO])
