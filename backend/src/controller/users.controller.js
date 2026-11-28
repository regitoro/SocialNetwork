const usersService = require('../service/users.service');
const { HttpError, asyncHandler } = require('../libs/errors');
const { readBoolean, readBirthdate, readPagination, readPositiveInt } = require('../libs/validators');

const { MIN_SEARCH_LENGTH, MAX_SEARCH_LENGTH, MAX_BIO, REQUEST_TYPES } = usersService;

// --- Validaciones ---

function readSearchQuery(value) {
  const q = typeof value === 'string' ? value.trim() : '';
  if (q.length < MIN_SEARCH_LENGTH) {
    throw new HttpError(400, `Escribe al menos ${MIN_SEARCH_LENGTH} caracteres para buscar`);
  }
  if (q.length > MAX_SEARCH_LENGTH) {
    throw new HttpError(400, `La búsqueda debe tener máximo ${MAX_SEARCH_LENGTH} caracteres`);
  }
  return q;
}

// Bio opcional: vacía o null → null (borrar la bio)
function readBio(value) {
  if (value === null) return null;
  if (typeof value !== 'string') {
    throw new HttpError(400, 'La bio debe ser texto');
  }
  const bio = value.trim();
  if (bio.length > MAX_BIO) {
    throw new HttpError(400, `La bio debe tener máximo ${MAX_BIO} caracteres`);
  }
  return bio || null;
}

// ?type=received|sent (por defecto: received)
function readRequestType(value) {
  if (value === undefined || value === '') return REQUEST_TYPES.RECEIVED;
  if (!Object.values(REQUEST_TYPES).includes(value)) {
    throw new HttpError(400, `El tipo debe ser ${Object.values(REQUEST_TYPES).join(' o ')}`);
  }
  return value;
}

// --- Handlers ---

// GET /users/search?q=  → { users: [{ id, username, role, avatar_url }] }
const search = asyncHandler(async (req, res) => {
  const users = await usersService.searchUsers(readSearchQuery(req.query.q));
  res.json({ users });
});

// GET /users/:username → { user } (perfil público)
const getProfile = asyncHandler(async (req, res) => {
  const user = await usersService.getProfile(req.user, req.params.username);
  res.json({ user });
});

// GET /users/:username/posts?cursor=&limit= → { posts, nextCursor }
const getUserPosts = asyncHandler(async (req, res) => {
  const result = await usersService.getUserPosts(req.user, req.params.username, readPagination(req.query));
  res.json(result);
});

// PATCH /users/me  { bio?, birthdate? } → { user }
// Datos de identidad que NADIE cambia desde el perfil (el nombre completo solo lo corrige un Administrador)
const LOCKED_FIELDS = ['full_name', 'username', 'email'];

const updateMe = asyncHandler(async (req, res) => {
  const body = req.body || {};
  if (LOCKED_FIELDS.some((field) => body[field] !== undefined)) {
    throw new HttpError(400, 'El nombre completo, el usuario y el correo no se pueden cambiar desde el perfil');
  }
  const changes = {};
  if (body.bio !== undefined) changes.bio = readBio(body.bio);
  if (body.birthdate !== undefined) changes.birthdate = readBirthdate(body.birthdate);
  if (Object.keys(changes).length === 0) {
    throw new HttpError(400, 'No hay cambios que guardar');
  }
  const user = await usersService.updateMe(req.user.id, changes);
  res.json({ user });
});

// PATCH /users/me/privacy  { is_private: boolean } → { user }
const updatePrivacy = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const user = await usersService.updatePrivacy(req.user.id, readBoolean(body.is_private, 'is_private'));
  res.json({ user });
});

// PUT /users/me/avatar  multipart con UNA imagen en el campo "avatar" → { user }
const setAvatar = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length !== 1) {
    throw new HttpError(400, 'Envía una imagen en el campo "avatar"');
  }
  const user = await usersService.setAvatar(req.user.id, req.files[0]);
  res.json({ user });
});

// DELETE /users/me/avatar → { user }
const removeAvatar = asyncHandler(async (req, res) => {
  const user = await usersService.removeAvatar(req.user.id);
  res.json({ user });
});

// --- Amistades (cada acción responde { user_id, friendship_status, request_id }) ---

// GET /users/me/friends?cursor=&limit= → { friends, nextCursor }
const getMyFriends = asyncHandler(async (req, res) => {
  res.json(await usersService.getMyFriends(req.user.id, readPagination(req.query)));
});

// GET /users/me/friend-requests?type=received|sent&cursor=&limit= → { requests, nextCursor }
const getFriendRequests = asyncHandler(async (req, res) => {
  const type = readRequestType(req.query.type);
  res.json(await usersService.getFriendRequests(req.user.id, type, readPagination(req.query)));
});

// GET /users/me/friend-requests/count → { count } (recibidas sin leer)
const countFriendRequests = asyncHandler(async (req, res) => {
  res.json({ count: await usersService.countUnreadFriendRequests(req.user.id) });
});

// POST /users/:id/friend-request
const sendFriendRequest = asyncHandler(async (req, res) => {
  const targetId = readPositiveInt(req.params.id, 'El id del usuario');
  res.json(await usersService.sendFriendRequest(req.user.id, targetId));
});

// POST /users/friend-requests/:requestId/accept
const acceptFriendRequest = asyncHandler(async (req, res) => {
  const requestId = readPositiveInt(req.params.requestId, 'El id de la solicitud');
  res.json(await usersService.acceptFriendRequest(req.user.id, requestId));
});

// DELETE /users/friend-requests/:requestId (rechazar si eres el receptor, cancelar si eres el emisor)
const deleteFriendRequest = asyncHandler(async (req, res) => {
  const requestId = readPositiveInt(req.params.requestId, 'El id de la solicitud');
  res.json(await usersService.deleteFriendRequest(req.user.id, requestId));
});

// DELETE /users/:id/friend
const removeFriend = asyncHandler(async (req, res) => {
  const friendId = readPositiveInt(req.params.id, 'El id del usuario');
  res.json(await usersService.removeFriend(req.user.id, friendId));
});

module.exports = {
  search,
  getProfile,
  getUserPosts,
  updateMe,
  updatePrivacy,
  setAvatar,
  removeAvatar,
  getMyFriends,
  getFriendRequests,
  countFriendRequests,
  sendFriendRequest,
  acceptFriendRequest,
  deleteFriendRequest,
  removeFriend,
};
