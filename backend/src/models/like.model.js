const { Model, DataTypes } = require('sequelize');

const LIKE_TABLE = 'likes';

const LikeSchema = {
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
  post_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'posts', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
};

class Like extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: LIKE_TABLE,
      modelName: 'Like',
      indexes: [
        // Un usuario solo puede dar un like por post
        { unique: true, fields: ['user_id', 'post_id'] },
        // Para contar rápido los likes de cada post (likes_count)
        { fields: ['post_id'] },
      ],
    };
  }
}

module.exports = { Like, LikeSchema, LIKE_TABLE };
