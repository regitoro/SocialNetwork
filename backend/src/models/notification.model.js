const { Model, DataTypes } = require('sequelize');
const { NOTIFICATION_TYPES } = require('../libs/notificationTypes');

const NOTIFICATION_TABLE = 'notifications';

// Un aviso para user_id provocado por actor_id (null = lo generó el sistema).
//
// Qué guarda reference_id según el type (no es FK porque apunta a tablas distintas):
// - like, comment, comment_reply, mention → id del post
// - marketplace_like, marketplace_comment, marketplace_comment_reply, marketplace_mention → id del producto
// - friend_request    → id de la solicitud (fila de friends)
// - friend_accepted   → id del usuario que aceptó (igual a actor_id)
// - notice            → id de la noticia
// - group_invite, group_join_request, group_join_accepted → id del grupo
// - event             → id del evento de grupo (school_events)
// - account_request   → id del usuario que se registró (igual a actor_id; a los administradores)
// - court_request, court_approved, court_rejected, court_cancelled_by_game → id del apartado (court_reservations)
const NotificationSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  // Quien la recibe
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  // Quien la provoca (null = sistema)
  actor_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  type: {
    type: DataTypes.ENUM(...Object.values(NOTIFICATION_TYPES)),
    allowNull: false,
  },
  reference_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  is_read: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
};

class Notification extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: NOTIFICATION_TABLE,
      modelName: 'Notification',
      indexes: [
        // Para la lista de un usuario y su contador de no leídas
        { fields: ['user_id', 'is_read'] },
      ],
    };
  }
}

module.exports = { Notification, NotificationSchema, NOTIFICATION_TABLE };
