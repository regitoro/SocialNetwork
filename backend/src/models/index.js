const { Role, RoleSchema } = require('./role.model');
const { User, UserSchema } = require('./user.model');
const { Profile, ProfileSchema } = require('./profile.model');
const { Recover, RecoverSchema } = require('./recover.model');
const { Level, LevelSchema } = require('./level.model');
const { Post, PostSchema } = require('./post.model');
const { Like, LikeSchema } = require('./like.model');
const { Comment, CommentSchema } = require('./comment.model');

// Inicializa todos los modelos y define sus asociaciones.
// Se llama una sola vez desde libs/sequelize.js.
function setupModels(sequelize) {
  Role.init(RoleSchema, Role.config(sequelize));
  User.init(UserSchema, User.config(sequelize));
  Profile.init(ProfileSchema, Profile.config(sequelize));
  Recover.init(RecoverSchema, Recover.config(sequelize));
  Level.init(LevelSchema, Level.config(sequelize));
  Post.init(PostSchema, Post.config(sequelize));
  Like.init(LikeSchema, Like.config(sequelize));
  Comment.init(CommentSchema, Comment.config(sequelize));

  // roles 1 ─ N users
  Role.hasMany(User, { as: 'users', foreignKey: 'role_id' });
  User.belongsTo(Role, { as: 'role', foreignKey: 'role_id', onDelete: 'RESTRICT' });

  // users 1 ─ 1 profiles (si se borra el user, se borra su profile)
  User.hasOne(Profile, { as: 'profile', foreignKey: 'user_id', onDelete: 'CASCADE' });
  Profile.belongsTo(User, { as: 'user', foreignKey: 'user_id', onDelete: 'CASCADE' });

  // users 1 ─ N recovers
  User.hasMany(Recover, { as: 'recovers', foreignKey: 'user_id', onDelete: 'CASCADE' });
  Recover.belongsTo(User, { as: 'user', foreignKey: 'user_id', onDelete: 'CASCADE' });

  // levels 1 ─ N posts (no se puede borrar un nivel que esté en uso)
  Level.hasMany(Post, { as: 'posts', foreignKey: 'level_id' });
  Post.belongsTo(Level, { as: 'level', foreignKey: 'level_id', onDelete: 'RESTRICT' });

  // users 1 ─ N posts (el usuario de un post se llama "author")
  User.hasMany(Post, { as: 'posts', foreignKey: 'user_id', onDelete: 'CASCADE' });
  Post.belongsTo(User, { as: 'author', foreignKey: 'user_id', onDelete: 'CASCADE' });

  // posts 1 ─ N likes / users 1 ─ N likes
  Post.hasMany(Like, { as: 'likes', foreignKey: 'post_id', onDelete: 'CASCADE' });
  Like.belongsTo(Post, { as: 'post', foreignKey: 'post_id', onDelete: 'CASCADE' });
  User.hasMany(Like, { as: 'likes', foreignKey: 'user_id', onDelete: 'CASCADE' });
  Like.belongsTo(User, { as: 'user', foreignKey: 'user_id', onDelete: 'CASCADE' });

  // posts 1 ─ N comments / users 1 ─ N comments
  Post.hasMany(Comment, { as: 'comments', foreignKey: 'post_id', onDelete: 'CASCADE' });
  Comment.belongsTo(Post, { as: 'post', foreignKey: 'post_id', onDelete: 'CASCADE' });
  User.hasMany(Comment, { as: 'comments', foreignKey: 'user_id', onDelete: 'CASCADE' });
  Comment.belongsTo(User, { as: 'author', foreignKey: 'user_id', onDelete: 'CASCADE' });
}

module.exports = {
  setupModels,
  Role,
  User,
  Profile,
  Recover,
  Level,
  Post,
  Like,
  Comment,
};
