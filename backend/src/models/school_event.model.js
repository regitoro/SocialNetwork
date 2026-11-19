const { Model, DataTypes } = require('sequelize');
const { MAX_TITLE, MAX_LOCATION } = require('../libs/calendar');

const SCHOOL_EVENT_TABLE = 'school_events';

// Un evento del calendario.
// - group_id null → evento ESCOLAR (global): lo crean Administrativo y Administrador; cada usuario decide si lo
//   agrega a su calendario (fila en user_calendar).
// - group_id con valor → evento de GRUPO: aparece solo en el calendario de los miembros activos del grupo.
// Fechas DATEONLY: se manejan como texto 'YYYY-MM-DD' (ver libs/calendar.js). end_date (opcional, >= event_date)
// para los eventos de varios días. event_time null = todo el día.
const SchoolEventSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  title: {
    type: DataTypes.STRING(MAX_TITLE),
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  event_date: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  end_date: {
    type: DataTypes.DATEONLY,
    allowNull: true,
  },
  event_time: {
    type: DataTypes.TIME,
    allowNull: true,
  },
  location: {
    type: DataTypes.STRING(MAX_LOCATION),
    allowNull: true,
  },
  category_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'calendar_categories', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  group_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'user_groups', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  // RESTRICT: no se puede borrar un usuario que creó eventos
  created_by: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
};

class SchoolEvent extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: SCHOOL_EVENT_TABLE,
      modelName: 'SchoolEvent',
      indexes: [{ fields: ['event_date'] }, { fields: ['group_id'] }],
    };
  }
}

module.exports = { SchoolEvent, SchoolEventSchema, SCHOOL_EVENT_TABLE };
