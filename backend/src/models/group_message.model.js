const { Model, DataTypes } = require('sequelize');

const GROUP_MESSAGE_TABLE = 'group_messages';

// Un mensaje del chat de un grupo. Lo leen solo los miembros activos.
// No crea filas en notifications: los no leídos se cuentan con group_members.last_read_at.
const GroupMessageSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  group_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'user_groups', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  // Remitente
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
};

class GroupMessage extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: GROUP_MESSAGE_TABLE,
      modelName: 'GroupMessage',
      indexes: [
        // Historial en orden, último mensaje (actividad del grupo) y no leídos
        { fields: ['group_id', 'created_at'] },
      ],
    };
  }
}

module.exports = { GroupMessage, GroupMessageSchema, GROUP_MESSAGE_TABLE };
