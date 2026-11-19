const { Model, DataTypes } = require('sequelize');

const POST_TABLE = 'posts';

const PostSchema = {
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
  // null = muro general. Con valor = publicación de un grupo (la ven sus miembros activos).
  group_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'user_groups', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  level_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1, // 1 = Institucional (ver seed). El service siempre manda level_id buscado por nombre.
    references: { model: 'levels', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  // null permitido solo si el post trae imágenes (se valida en el service)
  content: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
};

class Post extends Model {
  static config(sequelize) {
    return {
      sequelize,
      tableName: POST_TABLE,
      modelName: 'Post',
      indexes: [
        { fields: ['user_id'] },
        { fields: ['group_id'] },
        { fields: ['created_at'] },
      ],
    };
  }
}

module.exports = { Post, PostSchema, POST_TABLE };
