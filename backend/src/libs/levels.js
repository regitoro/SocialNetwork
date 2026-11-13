const { ROLES } = require('./roles');

// Niveles de visibilidad de una publicación. Úsalos siempre desde aquí, nunca escritos a mano.
// No hay nivel "Público": toda la red requiere sesión, así que Institucional ya es "todos".
// El orden importa para el seed: Institucional debe quedar con id 1 (valor por defecto de posts.level_id).
const LEVELS = Object.freeze({
  INSTITUCIONAL: 'Institucional', // toda la comunidad con sesión (publicación "Oficial")
  AMIGOS: 'Amigos', // cuenta pública: todos; cuenta privada: solo sus amigos
  PRIVADO: 'Privado', // solo el autor
});

// ÚNICO lugar donde vive la regla "qué niveles puede usar cada rol".
// El PRIMER nivel de cada lista es el nivel por defecto de ese rol.
const STAFF_LEVELS = Object.freeze([LEVELS.INSTITUCIONAL, LEVELS.AMIGOS, LEVELS.PRIVADO]);
const COMMUNITY_LEVELS = Object.freeze([LEVELS.AMIGOS, LEVELS.PRIVADO]);

const ALLOWED_LEVELS_BY_ROLE = Object.freeze({
  [ROLES.ADMINISTRADOR]: STAFF_LEVELS,
  [ROLES.ADMINISTRATIVO]: STAFF_LEVELS,
  [ROLES.DOCENTE]: COMMUNITY_LEVELS,
  [ROLES.ALUMNO]: COMMUNITY_LEVELS,
});

// Nombres de los niveles que puede usar un rol (lista vacía si el rol no existe)
function getAllowedLevels(role) {
  return ALLOWED_LEVELS_BY_ROLE[role] ?? [];
}

// Nivel que se usa si el usuario no elige uno: Institucional para Administrador/Administrativo,
// Amigos para Docente/Alumno
function getDefaultLevel(role) {
  return getAllowedLevels(role)[0];
}

function canUseLevel(role, levelName) {
  return getAllowedLevels(role).includes(levelName);
}

module.exports = { LEVELS, getAllowedLevels, getDefaultLevel, canUseLevel };
