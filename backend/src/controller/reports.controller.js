const reportsService = require('../service/reports.service');
const { HttpError, asyncHandler } = require('../libs/errors');
const { readPositiveInt, readOptionalPositiveInt } = require('../libs/validators');
const { readModeration } = require('../libs/moderation');
const {
  REPORT_TARGETS,
  REPORT_CATEGORIES,
  REPORT_STATUS,
  REPORT_ACTIONS,
  MAX_REPORT_DETAILS,
} = require('../libs/reports');

const TARGET_VALUES = Object.values(REPORT_TARGETS);
const CATEGORY_VALUES = Object.values(REPORT_CATEGORIES);
const STATUS_VALUES = Object.values(REPORT_STATUS);
const ACTION_VALUES = Object.values(REPORT_ACTIONS);

// --- Validaciones (las comparten las rutas de usuario y las del administrador) ---

// Valor de un enum. optional: vacío → undefined (filtros de la lista)
function readEnum(value, allowed, label, { optional = false } = {}) {
  if (optional && (value === undefined || value === '')) return undefined;
  if (!allowed.includes(value)) {
    throw new HttpError(400, `${label} debe ser uno de: ${allowed.join(', ')}`);
  }
  return value;
}

// Detalles opcionales: con trim, máximo MAX_REPORT_DETAILS. Vacío → null.
function readDetails(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new HttpError(400, 'Los detalles deben ser texto');
  }
  const details = value.trim();
  if (details.length > MAX_REPORT_DETAILS) {
    throw new HttpError(400, `Los detalles deben tener máximo ${MAX_REPORT_DETAILS} caracteres`);
  }
  return details || null;
}

// --- Usuario ---

// POST /reports { target_type, target_id, category, details? } → 201 { report }
const createReport = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const report = await reportsService.createReport(req.user, {
    target_type: readEnum(body.target_type, TARGET_VALUES, 'El tipo de reporte'),
    target_id: readPositiveInt(body.target_id, 'El id del contenido'),
    category: readEnum(body.category, CATEGORY_VALUES, 'La categoría'),
    details: readDetails(body.details),
  });
  res.status(201).json({ report });
});

// --- Administrador (montadas en /admin, que ya exige el rol) ---

// GET /admin/reports?status=&type=&category=&page=&limit= → { reports, total, page, total_pages }
const listReports = asyncHandler(async (req, res) => {
  const { query } = req;
  res.json(
    await reportsService.listReports(req.user, {
      status: readEnum(query.status, STATUS_VALUES, 'El estado', { optional: true }),
      type: readEnum(query.type, TARGET_VALUES, 'El tipo', { optional: true }),
      category: readEnum(query.category, CATEGORY_VALUES, 'La categoría', { optional: true }),
      page: readOptionalPositiveInt(query.page, 'La página') ?? 1,
      limit: readOptionalPositiveInt(query.limit, 'El límite'),
    })
  );
});

// GET /admin/reports/pending-count → { pending_count }
const getPendingCount = asyncHandler(async (req, res) => {
  res.json({ pending_count: await reportsService.countPending(req.user) });
});

// GET /admin/reports/:id/content → contenido actual del objetivo (vista de moderación, solo lectura)
const getReportContent = asyncHandler(async (req, res) => {
  const reportId = readPositiveInt(req.params.id, 'El id del reporte');
  res.json(await reportsService.getReportContent(req.user, reportId));
});

// Acciones que piden el motivo (reason_category) y aceptan un mensaje para el autor
const ACTIONS_WITH_REASON = [REPORT_ACTIONS.WARN, REPORT_ACTIONS.DELETE_CONTENT];

// PATCH /admin/reports/:id { action, reason_category?, message?, also_warn? } → { report, resolved_count, pending_count }
// warn y delete_content: reason_category obligatoria y message opcional. also_warn (solo delete_content): true
// para registrar también una advertencia.
const resolveReport = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const reportId = readPositiveInt(req.params.id, 'El id del reporte');
  const action = readEnum(body.action, ACTION_VALUES, 'La acción');
  const needsReason = ACTIONS_WITH_REASON.includes(action);
  const moderation = needsReason ? readModeration(body, { required: true }) : {};
  if (body.also_warn !== undefined && typeof body.also_warn !== 'boolean') {
    throw new HttpError(400, 'also_warn debe ser true o false');
  }
  const alsoWarn = action === REPORT_ACTIONS.DELETE_CONTENT && body.also_warn === true;
  res.json(await reportsService.resolveReport(req.user, reportId, action, { ...moderation, alsoWarn }));
});

module.exports = { createReport, listReports, getPendingCount, getReportContent, resolveReport };
