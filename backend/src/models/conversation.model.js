const { Model, DataTypes } = require('sequelize');

const CONVERSATION_TABLE = 'conversations';

// Chat privado entre dos usuarios. UNA sola fila por pareja, sin importar quién la inició:
// el índice único cubre (A, B) y chat.service revisa que no exista (B, A) antes de crearla.
// updated_at se actualiza con cada mensaje para ordenar la bandeja (la más reciente arriba).
// Marketplace: from_marketplace = true si alguien la inició (o la reutilizó) para contactar a un vendedor; así se
// puede escribir aunque no sean amigos y la cuenta sea privada (canMessage). Nunca vuelve a false, aunque el
// producto se venda o se borre. marketplace_post_id = el producto desde el que se contactó (para la barra del
// chat); queda en null si el producto se borra.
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
  marketplace_post_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'marketplace_posts', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  from_marketplace: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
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
