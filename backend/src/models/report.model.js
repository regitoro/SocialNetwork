const { Model, DataTypes } = require('sequelize');
const { REPORT_TARGETS, REPORT_CATEGORIES, REPORT_STATUS, MAX_REPORT_DETAILS } = require('../libs/reports');

const REPORT_TABLE = 'reports';

// Un reporte de reporter_id sobre un contenido (target_type + target_id).
// target_id no es FK porque apunta a tablas distintas según target_type:
// - post → posts.id, comment → comments.id, user → users.id, message → messages.id
// reported_user_id (autor del contenido) y target_snapshot (copia del texto al reportar) los llena el backend;
// así el administrador ve qué se reportó aunque el contenido ya se haya editado o borrado.
const ReportSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  reporter_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  reported_user_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  target_type: {
    type: DataTypes.ENUM(...Object.values(REPORT_TARGETS)),
    allowNull: false,
  },
  target_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  category: {
    type: DataTypes.ENUM(...Object.values(REPORT_CATEGORIES)),
    allowNull: false,
  },
  details: {
    type: DataTypes.STRING(MAX_REPORT_DETAILS),
    allowNull: true,
  },
  target_snapshot: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  status: {
    type: DataTypes.ENUM(...Object.values(REPORT_STATUS)),
    allowNull: false,
    defaultValue: REPORT_STATUS.PENDING,
  },
  reviewed_by: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  reviewed_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
};

class Report extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: REPORT_TABLE,
      modelName: 'Report',
      indexes: [
        // Nadie reporta lo mismo dos veces
        { unique: true, fields: ['reporter_id', 'target_type', 'target_id'] },
        // Reportes del mismo contenido (same_target_count y resolver todos juntos)
        { fields: ['target_type', 'target_id'] },
        // Filtro por estado y contador de pendientes
        { fields: ['status'] },
      ],
    };
  }
}

module.exports = { Report, ReportSchema, REPORT_TABLE };
