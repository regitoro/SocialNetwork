const usersService = require('../service/users.service');
const { HttpError, asyncHandler } = require('../libs/errors');

// --- Validaciones ---

function readBoolean(value, field) {
  if (typeof value !== 'boolean') {
    throw new HttpError(400, `${field} debe ser true o false`);
  }
  return value;
}

// --- Handlers ---

// PATCH /users/me/privacy  { is_private: boolean } → { user }
const updatePrivacy = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const user = await usersService.updatePrivacy(req.user.id, readBoolean(body.is_private, 'is_private'));
  res.json({ user });
});

module.exports = { updatePrivacy };
