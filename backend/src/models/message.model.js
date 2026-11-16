const { Model, DataTypes } = require('sequelize');

const MESSAGE_TABLE = 'messages';

// Un mensaje de una conversación privada. is_read: el OTRO participante ya lo vio ("Visto").
// Los mensajes no crean filas en notifications: el chat tiene su propio contador de no leídos.
const MessageSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  conversation_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'conversations', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  sender_id: {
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
  is_read: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
};

class Message extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: MESSAGE_TABLE,
      modelName: 'Message',
      indexes: [
        // Historial de una conversación en orden
        { fields: ['conversation_id', 'created_at'] },
      ],
    };
  }
}

module.exports = { Message, MessageSchema, MESSAGE_TABLE };
