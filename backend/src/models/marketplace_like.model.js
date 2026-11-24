const { Model, DataTypes } = require('sequelize');

const MARKETPLACE_LIKE_TABLE = 'marketplace_likes';

// "Me interesa" de un usuario en un producto (guarda el producto en su pestaña "Guardados").
// El vendedor no puede darle like a su propio producto (lo valida marketplace.service).
const MarketplaceLikeSchema = {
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
  marketplace_post_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'marketplace_posts', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
};

class MarketplaceLike extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: MARKETPLACE_LIKE_TABLE,
      modelName: 'MarketplaceLike',
      // Un usuario solo puede guardar una vez cada producto
      indexes: [{ unique: true, fields: ['user_id', 'marketplace_post_id'] }],
    };
  }
}

module.exports = { MarketplaceLike, MarketplaceLikeSchema, MARKETPLACE_LIKE_TABLE };
