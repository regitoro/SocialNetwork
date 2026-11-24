const { Model, DataTypes } = require('sequelize');
const { MAX_TITLE } = require('../libs/calendar');

const USER_CALENDAR_TABLE = 'user_calendar';

// El calendario personal de un usuario. Cada fila es UNA de dos cosas:
// - event_id con valor → un evento ESCOLAR que el usuario agregó a su calendario (title y event_date van en null).
// - event_id null → una TAREA personal: title y event_date son obligatorios (lo valida calendar.service) y tiene
//   su color (de TASK_COLORS).
// Los eventos de grupo NO tienen fila aquí: aparecen solos en el calendario de los miembros.
// El índice único (user_id, event_id) evita agregar dos veces el mismo evento; PostgreSQL permite varios null,
// así que las tareas no chocan entre sí.
const UserCalendarSchema = {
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
  event_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'school_events', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  title: {
    type: DataTypes.STRING(MAX_TITLE),
    allowNull: true,
  },
  event_date: {
    type: DataTypes.DATEONLY,
    allowNull: true,
  },
  // Solo en las tareas: uno de TASK_COLORS (lo valida el controller; si no viene, DEFAULT_TASK_COLOR).
  // En los eventos agregados va en null (usan el color de su categoría).
  color: {
    type: DataTypes.STRING(7),
    allowNull: true,
  },
  is_completed: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
};

class UserCalendar extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: USER_CALENDAR_TABLE,
      modelName: 'UserCalendar',
      indexes: [
        { unique: true, fields: ['user_id', 'event_id'] },
        { fields: ['user_id', 'event_date'] },
      ],
    };
  }
}

module.exports = { UserCalendar, UserCalendarSchema, USER_CALENDAR_TABLE };
