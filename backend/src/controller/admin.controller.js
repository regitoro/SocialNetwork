const adminService = require('../service/admin.service');
const { HttpError, asyncHandler } = require('../libs/errors');
const { readBoolean, readPositiveInt, readOptionalPositiveInt } = require('../libs/validators');
const { ROLES } = require('../libs/roles');
const { USER_STATUS } = require('../libs/admin');
const { readNewAccountEmail } = require('./auth.controller');
const { readFullName } = require('../libs/auth');

const { MAX_QUERY_LENGTH } = adminService;
const ROLE_NAMES = Object.values(ROLES);
const STATUS_VALUES = Object.values(USER_STATUS);

// --- Validaciones ---

// Nombre de un rol existente (obligatorio en el body, opcional en el filtro)
function readRole(value, { optional = false } = {}) {
  if (optional && (value === undefined || value === '')) return undefined;
  if (!ROLE_NAMES.includes(value)) {
    throw new HttpError(400, `El rol debe ser uno de: ${ROLE_NAMES.join(', ')}`);
  }
  return value;
}

function readStatus(value) {
  if (value === undefined || value === '') return undefined;
  if (!STATUS_VALUES.includes(value)) {
    throw new HttpError(400, `El estado debe ser uno de: ${STATUS_VALUES.join(', ')}`);
  }
  return value;
}

// Búsqueda opcional por username o email
function readQuery(value) {
  const q = typeof value === 'string' ? value.trim() : '';
  if (q.length > MAX_QUERY_LENGTH) {
    throw new HttpError(400, `La búsqueda debe tener máximo ${MAX_QUERY_LENGTH} caracteres`);
  }
  return q || undefined;
}

const readUserId = (req) => readPositiveInt(req.params.id, 'El id del usuario');

// --- Handlers ---

// GET /admin/stats → { users: { total, active, suspended, new_last_7_days, by_role }, posts, messages, pending_reports }
const getStats = asyncHandler(async (req, res) => {
  res.json(await adminService.getStats(req.user));
});

// GET /admin/users?q=&role=&status=active|suspended|pending&page=&limit= → { users, total, page, total_pages }
const listUsers = asyncHandler(async (req, res) => {
  res.json(
    await adminService.listUsers({
      q: readQuery(req.query.q),
      role: readRole(req.query.role, { optional: true }),
      status: readStatus(req.query.status),
      page: readOptionalPositiveInt(req.query.page, 'La página') ?? 1,
      limit: readOptionalPositiveInt(req.query.limit, 'El límite'),
    })
  );
});

// PATCH /admin/users/:id/role  { role } → { user }
const changeRole = asyncHandler(async (req, res) => {
  const userId = readUserId(req);
  const role = readRole((req.body || {}).role);
  res.json({ user: await adminService.changeRole(req.user, userId, role) });
});

// PATCH /admin/users/:id/status  { is_active } → { user }
const setStatus = asyncHandler(async (req, res) => {
  const userId = readUserId(req);
  const isActive = readBoolean((req.body || {}).is_active, 'is_active');
  res.json({ user: await adminService.setStatus(req.user, userId, isActive) });
});

// GET /admin/users/pending-count → { pending_count } (cuentas por aprobar)
const getPendingCount = asyncHandler(async (req, res) => {
  res.json({ pending_count: await adminService.countPendingApprovals() });
});

// PATCH /admin/users/:id/approve → { user } (y el correo simulado "Tu cuenta fue aprobada")
const approveUser = asyncHandler(async (req, res) => {
  res.json({ user: await adminService.approveUser(req.user, readUserId(req)) });
});

// DELETE /admin/users/:id/reject → 204 (borra la cuenta; solo si nunca fue aprobada)
const rejectUser = asyncHandler(async (req, res) => {
  await adminService.rejectUser(req.user, readUserId(req));
  res.status(204).end();
});

// POST /admin/users { full_name, email, role } → 201 { user, temp_password } (la contraseña se muestra UNA vez).
// El username se genera del correo, como en el registro.
const createUser = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const result = await adminService.createUser(req.user, {
    fullName: readFullName(body.full_name),
    email: readNewAccountEmail(body.email), // solo correos institucionales (como en el registro)
    role: readRole(body.role),
  });
  res.status(201).json(result);
});

// PATCH /admin/users/:id/name { full_name } → { user } (corregir un error de escritura; el username no cambia)
const renameUser = asyncHandler(async (req, res) => {
  const user = await adminService.renameUser(req.user, readUserId(req), readFullName((req.body || {}).full_name));
  res.json({ user });
});

// POST /admin/users/:id/reset-password → { user, temp_password }
const resetUserPassword = asyncHandler(async (req, res) => {
  res.json(await adminService.resetUserPassword(req.user, readUserId(req)));
});

// GET /admin/emails?q=&page=&limit= → { emails, total, page, total_pages }
const listEmails = asyncHandler(async (req, res) => {
  res.json(
    await adminService.listEmails({
      q: readQuery(req.query.q),
      page: readOptionalPositiveInt(req.query.page, 'La página') ?? 1,
      limit: readOptionalPositiveInt(req.query.limit, 'El límite'),
    })
  );
});

// GET /admin/emails/:id → { email } (con body_text y body_html)
const getEmail = asyncHandler(async (req, res) => {
  res.json({ email: await adminService.getEmail(readPositiveInt(req.params.id, 'El id del correo')) });
});

module.exports = {
  renameUser,
  getStats,
  listUsers,
  changeRole,
  setStatus,
  getPendingCount,
  approveUser,
  rejectUser,
  createUser,
  resetUserPassword,
  listEmails,
  getEmail,
};
