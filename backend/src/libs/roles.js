// Nombres exactos de los roles. Úsalos siempre desde aquí, nunca escritos a mano.
// El orden importa para el seed: Alumno debe quedar con id 1 (valor por defecto de users.role_id).
const ROLES = Object.freeze({
  ALUMNO: 'Alumno',
  DOCENTE: 'Docente',
  ADMINISTRATIVO: 'Administrativo',
  ADMINISTRADOR: 'Administrador',
});

module.exports = { ROLES };
