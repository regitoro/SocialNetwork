const moderationService = require('../service/moderation.service');
const { asyncHandler } = require('../libs/errors');
const { readPositiveInt } = require('../libs/validators');

// Avisos de moderación (dominio moderation). Las rutas del usuario se montan en users.router (/users/me/moderation)
// y la del administrador en admin.router (/admin/users/:id/moderation, hereda authorize).

// GET /users/me/moderation → { actions } (mis avisos, del más reciente al más antiguo)
const getMine = asyncHandler(async (req, res) => {
  res.json({ actions: await moderationService.getMyActions(req.user) });
});

// GET /users/me/moderation/pending → { actions } (los que no he confirmado, del más antiguo al más nuevo)
const getMyPending = asyncHandler(async (req, res) => {
  res.json({ actions: await moderationService.getMyActions(req.user, { pendingOnly: true }) });
});

// PATCH /users/me/moderation/:id/acknowledge → { action } ("Entendido"; uno ajeno → 404)
const acknowledge = asyncHandler(async (req, res) => {
  const id = readPositiveInt(req.params.id, 'El id del aviso');
  res.json({ action: await moderationService.acknowledge(req.user, id) });
});

// GET /admin/users/:id/moderation → { actions } (historial de avisos de ese usuario, con quién los envió)
const getUserHistory = asyncHandler(async (req, res) => {
  const userId = readPositiveInt(req.params.id, 'El id del usuario');
  res.json({ actions: await moderationService.getUserActions(userId) });
});

module.exports = { getMine, getMyPending, acknowledge, getUserHistory };
