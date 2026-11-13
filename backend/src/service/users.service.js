const { Profile } = require('../models');
const authService = require('./auth.service');

// Cambia la privacidad de la cuenta. Devuelve el usuario actualizado (mismo formato que /auth/me).
// Afecta al momento a TODOS sus posts de nivel Amigos (la visibilidad no se guarda en el post).
async function updatePrivacy(userId, isPrivate) {
  const [profile] = await Profile.findOrCreate({ where: { user_id: userId } });
  await profile.update({ is_private: isPrivate });
  return authService.getMe(userId);
}

module.exports = { updatePrivacy };
