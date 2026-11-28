const { Model, DataTypes } = require('sequelize');
const { REPORT_CATEGORIES } = require('../libs/reports');
const { MODERATION_TYPES, MAX_MODERATION_MESSAGE } = require('../libs/moderation');

const MODERATION_ACTION_TABLE = 'moderation_actions';

// Aviso de moderación para user_id: una advertencia o que se eliminó contenido suyo.
// - content_snapshot: copia del contenido (puede que ya se haya borrado).
// - reason_category: el motivo, con las mismas categorías que los reportes.
// - report_id: el reporte que lo originó (si hubo). NUNCA se le muestra al usuario (ni quién reportó).
// - acknowledged_at: cuándo el usuario presionó "Entendido" (null = pendiente).
// Los crea solo moderation.service (createModerationAction), que además notifica al usuario.
const ModerationActionSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  moderator_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  type: {
    type: DataTypes.ENUM(...Object.values(MODERATION_TYPES)),
    allowNull: false,
  },
  content_type: {
    type: DataTypes.STRING(50),
    allowNull: true,
  },
  content_snapshot: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  reason_category: {
    type: DataTypes.ENUM(...Object.values(REPORT_CATEGORIES)),
    allowNull: false,
  },
  message: {
    type: DataTypes.STRING(MAX_MODERATION_MESSAGE),
    allowNull: true,
  },
  report_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'reports', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  acknowledged_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
};

class ModerationAction extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: MODERATION_ACTION_TABLE,
      modelName: 'ModerationAction',
      indexes: [{ fields: ['user_id', 'acknowledged_at'] }],
    };
  }
}

module.exports = { ModerationAction, ModerationActionSchema, MODERATION_ACTION_TABLE };
