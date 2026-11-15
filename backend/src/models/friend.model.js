const { Model, DataTypes } = require('sequelize');
const { FRIEND_STATUS } = require('../libs/friendship');

const FRIEND_TABLE = 'friends';

// Una fila por pareja de usuarios: la solicitud de amistad y, si se acepta, la amistad.
// sender_id = quien envió la solicitud, receptor_id = quien la recibió.
const FriendSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  sender_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  receptor_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  status: {
    type: DataTypes.ENUM(...Object.values(FRIEND_STATUS)),
    allowNull: false,
    defaultValue: FRIEND_STATUS.PENDING,
  },
  // El receptor ya vio la solicitud (para el contador del menú)
  is_read: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
};

class Friend extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: FRIEND_TABLE,
      modelName: 'Friend',
      indexes: [
        // No puede haber dos solicitudes A→B. (B→A lo valida el service antes de crear.)
        { unique: true, fields: ['sender_id', 'receptor_id'] },
        // Para buscar rápido las solicitudes recibidas y los amigos de alguien
        { fields: ['receptor_id', 'status'] },
      ],
    };
  }
}

module.exports = { Friend, FriendSchema, FRIEND_TABLE };
