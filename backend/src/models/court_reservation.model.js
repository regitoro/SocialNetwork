const { Model, DataTypes } = require('sequelize');
const { RESERVATION_STATUS, MAX_PURPOSE, MAX_REASON } = require('../libs/sports');

const COURT_RESERVATION_TABLE = 'court_reservations';

// Una solicitud para apartar una cancha (user_id = quien la pide).
// reservation_date es DATEONLY (texto 'YYYY-MM-DD'); start_time y end_time son horas exactas ('HH:00').
// Estados: pending → approved | rejected (la revisa un responsable) y pending/approved → cancelled.
// rejection_reason: motivo del rechazo (o "Horario ocupado" si se rechazó sola) y también el motivo cuando un
// responsable cancela un apartado ajeno. reviewed_by / reviewed_at: quién y cuándo la aprobó, rechazó o canceló.
// sports_game_id: el apartado automático de un partido (se crea, se mueve y se cancela con el partido; borrar el
// partido lo borra). null = una solicitud normal.
const CourtReservationSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  court_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'courts', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  reservation_date: {
    type: DataTypes.DATEONLY,
    allowNull: false,
  },
  start_time: {
    type: DataTypes.TIME,
    allowNull: false,
  },
  end_time: {
    type: DataTypes.TIME,
    allowNull: false,
  },
  purpose: {
    type: DataTypes.STRING(MAX_PURPOSE),
    allowNull: false,
  },
  status: {
    type: DataTypes.ENUM(...Object.values(RESERVATION_STATUS)),
    allowNull: false,
    defaultValue: RESERVATION_STATUS.PENDING,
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
  rejection_reason: {
    type: DataTypes.STRING(MAX_REASON),
    allowNull: true,
  },
  sports_game_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    unique: true, // un partido aparta como máximo una cancha
    references: { model: 'sports_games', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
};

class CourtReservation extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: COURT_RESERVATION_TABLE,
      modelName: 'CourtReservation',
      indexes: [{ fields: ['court_id', 'reservation_date', 'status'] }, { fields: ['user_id'] }],
    };
  }
}

module.exports = { CourtReservation, CourtReservationSchema, COURT_RESERVATION_TABLE };
