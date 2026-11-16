const { Model, DataTypes } = require('sequelize');

const CONVERSATION_TABLE = 'conversations';

// Chat privado entre dos usuarios. UNA sola fila por pareja, sin importar quién la inició:
// el índice único cubre (A, B) y chat.service revisa que no exista (B, A) antes de crearla.
// updated_at se actualiza con cada mensaje para ordenar la bandeja (la más reciente arriba).
const ConversationSchema = {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false,
  },
  // Quien inició la conversación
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
};

class Conversation extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: CONVERSATION_TABLE,
      modelName: 'Conversation',
      indexes: [
        { unique: true, fields: ['sender_id', 'receptor_id'] },
        // Para encontrar rápido las conversaciones donde alguien es el receptor (bandeja)
        { fields: ['receptor_id'] },
      ],
    };
  }
}

module.exports = { Conversation, ConversationSchema, CONVERSATION_TABLE };
