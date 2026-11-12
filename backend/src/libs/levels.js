// Niveles de visibilidad de una publicación. Úsalos siempre desde aquí, nunca escritos a mano.
// El orden importa para el seed: Público debe quedar con id 1 (valor por defecto de posts.level_id).
const LEVELS = Object.freeze({
  PUBLICO: 'Público',
  AMIGOS: 'Amigos',
  INSTITUCIONAL: 'Institucional',
  PRIVADO: 'Privado',
});

module.exports = { LEVELS };
