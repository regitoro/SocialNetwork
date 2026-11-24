const { Model, DataTypes } = require('sequelize');
const { DEFAULT_CATEGORY_COLOR, MAX_CATEGORY_NAME } = require('../libs/calendar');

const CALENDAR_CATEGORY_TABLE = 'calendar_categories';

// Categoría de los eventos del calendario (Académico, Exámenes...), con su color: uno de CATEGORY_COLORS
// (libs/calendar.js; lo valida el controller).
// La administran Administrativo y Administrador. Al borrarla, sus eventos quedan sin categoría (SET NULL).
// created_by RESTRICT: no se puede borrar un usuario que creó categorías.
const CalendarCategorySchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  name: {
    type: DataTypes.STRING(MAX_CATEGORY_NAME),
    allowNull: false,
    unique: true,
  },
  color: {
    type: DataTypes.STRING(7),
    allowNull: false,
    defaultValue: DEFAULT_CATEGORY_COLOR,
  },
  created_by: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
};

class CalendarCategory extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: CALENDAR_CATEGORY_TABLE,
      modelName: 'CalendarCategory',
    };
  }
}

module.exports = { CalendarCategory, CalendarCategorySchema, CALENDAR_CATEGORY_TABLE };
