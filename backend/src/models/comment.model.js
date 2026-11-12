const { Model, DataTypes } = require('sequelize');

const COMMENT_TABLE = 'comments';

const CommentSchema = {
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
  content: {
    type: DataTypes.STRING(500),
    allowNull: false,
  },
};

class Comment extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: COMMENT_TABLE,
      modelName: 'Comment',
      indexes: [{ fields: ['post_id'] }],
    };
  }
}

module.exports = { Comment, CommentSchema, COMMENT_TABLE };
