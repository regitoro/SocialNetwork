// Niveles de visibilidad de una publicación. Úsalos siempre desde aquí, nunca escritos a mano.
// No hay nivel "Público": toda la red requiere sesión, así que Institucional ya es "todos".
// El orden importa para el seed: Institucional debe quedar con id 1 (valor por defecto de posts.level_id).
const LEVELS = Object.freeze({
  INSTITUCIONAL: 'Institucional', // toda la comunidad con sesión
  AMIGOS: 'Amigos', // por ahora solo el autor (TODO: amigos cuando exista el módulo friends)
  PRIVADO: 'Privado', // solo el autor
});

module.exports = { LEVELS };
