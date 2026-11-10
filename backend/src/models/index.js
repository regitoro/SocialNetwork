const { Role, RoleSchema } = require('./role.model');
const { User, UserSchema } = require('./user.model');
const { Profile, ProfileSchema } = require('./profile.model');
const { Recover, RecoverSchema } = require('./recover.model');

// Inicializa todos los modelos y define sus asociaciones.
// Se llama una sola vez desde libs/sequelize.js.
function setupModels(sequelize) {
  Role.init(RoleSchema, Role.config(sequelize));
  User.init(UserSchema, User.config(sequelize));
  Profile.init(ProfileSchema, Profile.config(sequelize));
  Recover.init(RecoverSchema, Recover.config(sequelize));

  // roles 1 ─ N users
  Role.hasMany(User, { as: 'users', foreignKey: 'role_id' });
  User.belongsTo(Role, { as: 'role', foreignKey: 'role_id', onDelete: 'RESTRICT' });

  // users 1 ─ 1 profiles (si se borra el user, se borra su profile)
  User.hasOne(Profile, { as: 'profile', foreignKey: 'user_id', onDelete: 'CASCADE' });
  Profile.belongsTo(User, { as: 'user', foreignKey: 'user_id', onDelete: 'CASCADE' });

  // users 1 ─ N recovers
  User.hasMany(Recover, { as: 'recovers', foreignKey: 'user_id', onDelete: 'CASCADE' });
  Recover.belongsTo(User, { as: 'user', foreignKey: 'user_id', onDelete: 'CASCADE' });
}

module.exports = { setupModels, Role, User, Profile, Recover };
