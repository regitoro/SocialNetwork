const { HttpError } = require('./errors');

// Validaciones de entrada que comparten varios controllers. Todas lanzan HttpError 400 con un mensaje claro.

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// Máximo de una columna integer de PostgreSQL: un id más grande no puede existir (y la BD lo rechazaría con 500)
const MAX_INT = 2147483647;

// Entero positivo (ids de la URL, cursor, limit, level_id), de 1 a MAX_INT
function readPositiveInt(value, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > MAX_INT) {
    throw new HttpError(400, `${label} no es válido`);
  }
  return number;
}

// Igual que readPositiveInt, pero si no viene devuelve undefined
function readOptionalPositiveInt(value, label) {
  if (value === undefined || value === null || value === '') return undefined;
  return readPositiveInt(value, label);
}

// ?cursor=&limit= (cada service aplica su límite por defecto y su máximo)
function readPagination(query) {
  return {
    cursor: readOptionalPositiveInt(query.cursor, 'El cursor'),
    limit: readOptionalPositiveInt(query.limit, 'El límite'),
  };
}

function readBoolean(value, field) {
  if (typeof value !== 'boolean') {
    throw new HttpError(400, `${field} debe ser true o false`);
  }
  return value;
}

// Fecha AAAA-MM-DD real (no 2024-02-31) y no en el futuro. Vacío o null → null (sin fecha).
function readBirthdate(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = typeof value === 'string' && DATE_REGEX.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  const isRealDate = parsed && !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
  if (!isRealDate) {
    throw new HttpError(400, 'La fecha de nacimiento debe tener el formato AAAA-MM-DD');
  }
  if (parsed > new Date()) {
    throw new HttpError(400, 'La fecha de nacimiento no puede estar en el futuro');
  }
  return value;
}

module.exports = {
  MAX_INT,
  readPositiveInt,
  readOptionalPositiveInt,
  readPagination,
  readBoolean,
  readBirthdate,
};
