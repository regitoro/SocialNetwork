const reportsService = require('../service/reports.service');
const { HttpError, asyncHandler } = require('../libs/errors');
const { readPositiveInt, readOptionalPositiveInt } = require('../libs/validators');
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

// PATCH /admin/reports/:id { action } → { report, resolved_count, pending_count }
const resolveReport = asyncHandler(async (req, res) => {
  const reportId = readPositiveInt(req.params.id, 'El id del reporte');
  const action = readEnum((req.body || {}).action, ACTION_VALUES, 'La acción');
  res.json(await reportsService.resolveReport(req.user, reportId, action));
});

module.exports = { createReport, listReports, getPendingCount, resolveReport };
