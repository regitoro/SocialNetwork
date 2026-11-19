const groupsService = require('../service/groups.service');
const { HttpError, asyncHandler } = require('../libs/errors');
const { readPositiveInt, readPagination, readBoolean } = require('../libs/validators');
// Validación del texto y del client_id compartida con el chat privado
const { readMessageContent, readClientId } = require('../libs/chat');
const {
  GROUP_TYPES,
  GROUP_TYPE_LABELS,
  GROUP_ROLES,
  MEMBER_STATUS,
  MIN_GROUP_NAME,
  MAX_GROUP_NAME,
  MAX_GROUP_DESCRIPTION,
  MAX_GROUP_SEARCH,
} = require('../libs/groups');

const { LIST_SCOPES } = groupsService;
const TYPE_VALUES = Object.values(GROUP_TYPES);

// --- Validaciones ---

function readName(value) {
  if (typeof value !== 'string') {
    throw new HttpError(400, 'El nombre del grupo es obligatorio');
  }
  const name = value.trim();
  if (name.length < MIN_GROUP_NAME || name.length > MAX_GROUP_NAME) {
    throw new HttpError(400, `El nombre debe tener entre ${MIN_GROUP_NAME} y ${MAX_GROUP_NAME} caracteres`);
  }
  return name;
}

// Opcional: con trim; vacío o null → null (sin descripción)
function readDescription(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') {
    throw new HttpError(400, 'La descripción no es válida');
  }
  const description = value.trim();
  if (description.length > MAX_GROUP_DESCRIPTION) {
    throw new HttpError(400, `La descripción debe tener máximo ${MAX_GROUP_DESCRIPTION} caracteres`);
  }
  return description || null;
}

// optional: vacío → undefined (filtro de la lista)
function readType(value, { optional = false } = {}) {
  if (optional && (value === undefined || value === '')) return undefined;
  if (!TYPE_VALUES.includes(value)) {
    throw new HttpError(400, `El tipo debe ser ${Object.values(GROUP_TYPE_LABELS).join(' o ')} (${TYPE_VALUES.join(', ')})`);
  }
  return value;
}

function readScope(value) {
  if (value === undefined || value === '') return LIST_SCOPES.MINE;
  if (!Object.values(LIST_SCOPES).includes(value)) {
    throw new HttpError(400, `scope debe ser ${Object.values(LIST_SCOPES).join(' o ')}`);
  }
  return value;
}

// Búsqueda opcional: con trim; vacía → undefined
function readSearch(value) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new HttpError(400, 'La búsqueda no es válida');
  }
  const q = value.trim();
  if (q.length > MAX_GROUP_SEARCH) {
    throw new HttpError(400, `La búsqueda debe tener máximo ${MAX_GROUP_SEARCH} caracteres`);
  }
  return q || undefined;
}

function readMemberStatus(value) {
  if (value === undefined || value === '') return MEMBER_STATUS.ACTIVE;
  if (!Object.values(MEMBER_STATUS).includes(value)) {
    throw new HttpError(400, `status debe ser ${Object.values(MEMBER_STATUS).join(' o ')}`);
  }
  return value;
}

function readRole(value) {
  if (!Object.values(GROUP_ROLES).includes(value)) {
    throw new HttpError(400, `El rol debe ser ${Object.values(GROUP_ROLES).join(' o ')}`);
  }
  return value;
}

const readId = (req) => readPositiveInt(req.params.id, 'El id del grupo');
const readUserId = (value) => readPositiveInt(value, 'El id del usuario');

// --- Grupos ---

// GET /groups?scope=mine|discover&q=&type=&cursor=&limit= → { groups, nextCursor }
const getGroups = asyncHandler(async (req, res) => {
  res.json(
    await groupsService.getGroups(req.user, {
      ...readPagination(req.query),
      scope: readScope(req.query.scope),
      q: readSearch(req.query.q),
      type: readType(req.query.type, { optional: true }),
    })
  );
});

// GET /groups/:id → { group, permissions }
const getGroup = asyncHandler(async (req, res) => {
  res.json(await groupsService.getGroup(req.user, readId(req)));
});

// POST /groups { name, description?, type?, is_private? } → 201 { group, permissions }
const createGroup = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const result = await groupsService.createGroup(req.user, {
    name: readName(body.name),
    description: readDescription(body.description),
    type: body.type === undefined ? GROUP_TYPES.WORK : readType(body.type),
    // Sin is_private, el service usa el valor por defecto del tipo (Clase → privado, Trabajo → público)
    is_private: body.is_private === undefined ? undefined : readBoolean(body.is_private, 'is_private'),
  });
  res.status(201).json(result);
});

// PATCH /groups/:id { name?, description?, is_private? } → { group, permissions }. El tipo no se puede cambiar.
const updateGroup = asyncHandler(async (req, res) => {
  const id = readId(req);
  const body = req.body || {};
  if (body.type !== undefined) {
    throw new HttpError(400, 'El tipo del grupo no se puede cambiar');
  }
  const changes = {};
  if (body.name !== undefined) changes.name = readName(body.name);
  if (body.description !== undefined) changes.description = readDescription(body.description);
  if (body.is_private !== undefined) changes.is_private = readBoolean(body.is_private, 'is_private');
  if (Object.keys(changes).length === 0) {
    throw new HttpError(400, 'No hay cambios: envía name, description o is_private');
  }
  res.json(await groupsService.updateGroup(req.user, id, changes));
});

// DELETE /groups/:id → 204
const deleteGroup = asyncHandler(async (req, res) => {
  await groupsService.deleteGroup(req.user, readId(req));
  res.status(204).end();
});

// --- Entrar y salir ---

// POST /groups/:id/join → { group, permissions }
const joinGroup = asyncHandler(async (req, res) => {
  res.json(await groupsService.joinGroup(req.user, readId(req)));
});

// DELETE /groups/:id/join → { group, permissions } (cancela mi solicitud pendiente)
const cancelJoinRequest = asyncHandler(async (req, res) => {
  res.json(await groupsService.cancelJoinRequest(req.user, readId(req)));
});

// POST /groups/:id/leave → { group, permissions }
const leaveGroup = asyncHandler(async (req, res) => {
  res.json(await groupsService.leaveGroup(req.user, readId(req)));
});

// --- Miembros ---

// GET /groups/:id/members?status=active|pending → { members }
const getMembers = asyncHandler(async (req, res) => {
  res.json(await groupsService.getMembers(req.user, readId(req), readMemberStatus(req.query.status)));
});

// POST /groups/:id/members { user_id } → 201 { member }
const addMember = asyncHandler(async (req, res) => {
  const id = readId(req);
  const member = await groupsService.addMember(req.user, id, readUserId((req.body || {}).user_id));
  res.status(201).json({ member });
});

// POST /groups/:id/members/:userId/approve → { member }
const approveRequest = asyncHandler(async (req, res) => {
  const member = await groupsService.approveRequest(req.user, readId(req), readUserId(req.params.userId));
  res.json({ member });
});

// DELETE /groups/:id/members/:userId → 204 (rechaza una solicitud o expulsa)
const removeMember = asyncHandler(async (req, res) => {
  await groupsService.removeMember(req.user, readId(req), readUserId(req.params.userId));
  res.status(204).end();
});

// PATCH /groups/:id/members/:userId/role { role } → { member }
const setMemberRole = asyncHandler(async (req, res) => {
  const id = readId(req);
  const userId = readUserId(req.params.userId);
  const member = await groupsService.setMemberRole(req.user, id, userId, readRole((req.body || {}).role));
  res.json({ member });
});

// --- Chat del grupo ---

// GET /groups/unread-count → { unread_count }
const getUnreadCount = asyncHandler(async (req, res) => {
  res.json(await groupsService.getUnreadCount(req.user));
});

// GET /groups/:id/messages?cursor=&limit= → { messages, nextCursor } (del más nuevo al más viejo)
const getMessages = asyncHandler(async (req, res) => {
  res.json(await groupsService.getMessages(req.user, readId(req), readPagination(req.query)));
});

// POST /groups/:id/messages { content, client_id? } → 201 { message, client_id }
const sendMessage = asyncHandler(async (req, res) => {
  const id = readId(req);
  const body = req.body || {};
  const result = await groupsService.sendMessage(req.user, id, readMessageContent(body.content), readClientId(body.client_id));
  res.status(201).json(result);
});

// PATCH /groups/:id/read → { unread_count }
const markAsRead = asyncHandler(async (req, res) => {
  res.json(await groupsService.markAsRead(req.user, readId(req)));
});

module.exports = {
  getGroups,
  getGroup,
  createGroup,
  updateGroup,
  deleteGroup,
  joinGroup,
  cancelJoinRequest,
  leaveGroup,
  getMembers,
  addMember,
  approveRequest,
  removeMember,
  setMemberRole,
  getUnreadCount,
  getMessages,
  sendMessage,
  markAsRead,
};
