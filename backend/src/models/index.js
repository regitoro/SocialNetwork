const { Role, RoleSchema } = require('./role.model');
const { User, UserSchema } = require('./user.model');
const { Profile, ProfileSchema } = require('./profile.model');
const { Recover, RecoverSchema } = require('./recover.model');
const { Level, LevelSchema } = require('./level.model');
const { Post, PostSchema } = require('./post.model');
const { Like, LikeSchema } = require('./like.model');
const { Comment, CommentSchema } = require('./comment.model');
const { Image, ImageSchema } = require('./image.model');
const { PostImage, PostImageSchema } = require('./post_image.model');
const { Friend, FriendSchema } = require('./friend.model');
const { Notification, NotificationSchema } = require('./notification.model');
const { Conversation, ConversationSchema } = require('./conversation.model');
const { Message, MessageSchema } = require('./message.model');
const { Report, ReportSchema } = require('./report.model');
const { Notice, NoticeSchema } = require('./notice.model');
const { SimulatedEmail, SimulatedEmailSchema } = require('./simulated_email.model');
const { ModerationAction, ModerationActionSchema } = require('./moderation_action.model');
const { ModerationActionImage, ModerationActionImageSchema } = require('./moderation_action_image.model');
const { UserGroup, UserGroupSchema } = require('./user_group.model');
const { GroupMember, GroupMemberSchema } = require('./group_member.model');
const { GroupMessage, GroupMessageSchema } = require('./group_message.model');
const { CalendarCategory, CalendarCategorySchema } = require('./calendar_category.model');
const { SchoolEvent, SchoolEventSchema } = require('./school_event.model');
const { UserCalendar, UserCalendarSchema } = require('./user_calendar.model');
const { MarketplaceCategory, MarketplaceCategorySchema } = require('./marketplace_category.model');
const { MarketplacePost, MarketplacePostSchema } = require('./marketplace_post.model');
const { MarketplaceImage, MarketplaceImageSchema } = require('./marketplace_image.model');
const { MarketplaceLike, MarketplaceLikeSchema } = require('./marketplace_like.model');
const { MarketplaceComment, MarketplaceCommentSchema } = require('./marketplace_comment.model');
const { Court, CourtSchema } = require('./court.model');
const { SportsGame, SportsGameSchema } = require('./sports_game.model');
const { CourtReservation, CourtReservationSchema } = require('./court_reservation.model');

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
  Image.init(ImageSchema, Image.config(sequelize));
  PostImage.init(PostImageSchema, PostImage.config(sequelize));
  Friend.init(FriendSchema, Friend.config(sequelize));
  Notification.init(NotificationSchema, Notification.config(sequelize));
  Conversation.init(ConversationSchema, Conversation.config(sequelize));
  Message.init(MessageSchema, Message.config(sequelize));
  Report.init(ReportSchema, Report.config(sequelize));
  Notice.init(NoticeSchema, Notice.config(sequelize));
  SimulatedEmail.init(SimulatedEmailSchema, SimulatedEmail.config(sequelize));
  ModerationAction.init(ModerationActionSchema, ModerationAction.config(sequelize));
  ModerationActionImage.init(ModerationActionImageSchema, ModerationActionImage.config(sequelize));
  UserGroup.init(UserGroupSchema, UserGroup.config(sequelize));
  GroupMember.init(GroupMemberSchema, GroupMember.config(sequelize));
  GroupMessage.init(GroupMessageSchema, GroupMessage.config(sequelize));
  CalendarCategory.init(CalendarCategorySchema, CalendarCategory.config(sequelize));
  SchoolEvent.init(SchoolEventSchema, SchoolEvent.config(sequelize));
  UserCalendar.init(UserCalendarSchema, UserCalendar.config(sequelize));
  MarketplaceCategory.init(MarketplaceCategorySchema, MarketplaceCategory.config(sequelize));
  MarketplacePost.init(MarketplacePostSchema, MarketplacePost.config(sequelize));
  MarketplaceImage.init(MarketplaceImageSchema, MarketplaceImage.config(sequelize));
  MarketplaceLike.init(MarketplaceLikeSchema, MarketplaceLike.config(sequelize));
  MarketplaceComment.init(MarketplaceCommentSchema, MarketplaceComment.config(sequelize));
  Court.init(CourtSchema, Court.config(sequelize));
  SportsGame.init(SportsGameSchema, SportsGame.config(sequelize));
  CourtReservation.init(CourtReservationSchema, CourtReservation.config(sequelize));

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
  // comments 1 ─ N comments (respuestas de un comentario raíz)
  Comment.hasMany(Comment, { as: 'replies', foreignKey: 'parent_id', onDelete: 'CASCADE' });
  Comment.belongsTo(Comment, { as: 'parent', foreignKey: 'parent_id', onDelete: 'CASCADE' });

  // users 1 ─ N images (quien subió la imagen)
  User.hasMany(Image, { as: 'images', foreignKey: 'user_id', onDelete: 'CASCADE' });
  Image.belongsTo(User, { as: 'owner', foreignKey: 'user_id', onDelete: 'CASCADE' });

  // posts N ─ N images a través de post_images
  Post.belongsToMany(Image, { through: PostImage, as: 'images', foreignKey: 'post_id', otherKey: 'image_id' });
  Image.belongsToMany(Post, { through: PostImage, as: 'posts', foreignKey: 'image_id', otherKey: 'post_id' });
  // Acceso directo a la tabla intermedia (para cargar las imágenes de varios posts en una sola consulta)
  Post.hasMany(PostImage, { as: 'postImages', foreignKey: 'post_id', onDelete: 'CASCADE' });
  PostImage.belongsTo(Post, { as: 'post', foreignKey: 'post_id', onDelete: 'CASCADE' });
  PostImage.belongsTo(Image, { as: 'image', foreignKey: 'image_id', onDelete: 'CASCADE' });
  Image.hasMany(PostImage, { as: 'postImages', foreignKey: 'image_id', onDelete: 'CASCADE' });

  // profiles.avatar_id → images (si se borra la imagen, el perfil queda sin avatar)
  // El cambio de avatar se implementa más adelante; por ahora solo existe la relación.
  Profile.belongsTo(Image, { as: 'avatar', foreignKey: 'avatar_id', onDelete: 'SET NULL' });
  Image.hasOne(Profile, { as: 'avatarOf', foreignKey: 'avatar_id', onDelete: 'SET NULL' });

  // users 1 ─ N friends dos veces: solicitudes enviadas (sender) y recibidas (receptor)
  User.hasMany(Friend, { as: 'sentFriendRequests', foreignKey: 'sender_id', onDelete: 'CASCADE' });
  User.hasMany(Friend, { as: 'receivedFriendRequests', foreignKey: 'receptor_id', onDelete: 'CASCADE' });
  Friend.belongsTo(User, { as: 'sender', foreignKey: 'sender_id', onDelete: 'CASCADE' });
  Friend.belongsTo(User, { as: 'receptor', foreignKey: 'receptor_id', onDelete: 'CASCADE' });

  // users 1 ─ N notifications dos veces: las que recibe (recipient) y las que provoca (actor)
  User.hasMany(Notification, { as: 'notifications', foreignKey: 'user_id', onDelete: 'CASCADE' });
  Notification.belongsTo(User, { as: 'recipient', foreignKey: 'user_id', onDelete: 'CASCADE' });
  Notification.belongsTo(User, { as: 'actor', foreignKey: 'actor_id', onDelete: 'CASCADE' });

  // users 1 ─ N conversations dos veces: las que inició (sender) y en las que es receptor
  User.hasMany(Conversation, { as: 'startedConversations', foreignKey: 'sender_id', onDelete: 'CASCADE' });
  User.hasMany(Conversation, { as: 'receivedConversations', foreignKey: 'receptor_id', onDelete: 'CASCADE' });
  Conversation.belongsTo(User, { as: 'sender', foreignKey: 'sender_id', onDelete: 'CASCADE' });
  Conversation.belongsTo(User, { as: 'receptor', foreignKey: 'receptor_id', onDelete: 'CASCADE' });

  // conversations 1 ─ N messages / users 1 ─ N messages
  Conversation.hasMany(Message, { as: 'messages', foreignKey: 'conversation_id', onDelete: 'CASCADE' });
  Message.belongsTo(Conversation, { as: 'conversation', foreignKey: 'conversation_id', onDelete: 'CASCADE' });
  User.hasMany(Message, { as: 'messages', foreignKey: 'sender_id', onDelete: 'CASCADE' });
  Message.belongsTo(User, { as: 'sender', foreignKey: 'sender_id', onDelete: 'CASCADE' });

  // users 1 ─ N reports tres veces: quien reporta, el autor del contenido reportado y quien lo revisó.
  // Si se borra quien reporta se borran sus reportes; si se borra el reportado o el revisor, el reporte se conserva.
  User.hasMany(Report, { as: 'sentReports', foreignKey: 'reporter_id', onDelete: 'CASCADE' });
  User.hasMany(Report, { as: 'receivedReports', foreignKey: 'reported_user_id', onDelete: 'SET NULL' });
  Report.belongsTo(User, { as: 'reporter', foreignKey: 'reporter_id', onDelete: 'CASCADE' });
  Report.belongsTo(User, { as: 'reportedUser', foreignKey: 'reported_user_id', onDelete: 'SET NULL' });
  Report.belongsTo(User, { as: 'reviewer', foreignKey: 'reviewed_by', onDelete: 'SET NULL' });

  // users 1 ─ N notices (el autor). RESTRICT: no se puede borrar un usuario que publicó noticias.
  User.hasMany(Notice, { as: 'notices', foreignKey: 'user_id', onDelete: 'RESTRICT' });
  Notice.belongsTo(User, { as: 'author', foreignKey: 'user_id', onDelete: 'RESTRICT' });

  // users 1 ─ N simulated_emails (destinatario; al borrar el usuario el correo se conserva)
  User.hasMany(SimulatedEmail, { as: 'simulatedEmails', foreignKey: 'user_id', onDelete: 'SET NULL' });
  SimulatedEmail.belongsTo(User, { as: 'user', foreignKey: 'user_id', onDelete: 'SET NULL' });

  // Avisos de moderación: los recibe user_id; los envía moderator_id; report_id es el reporte que los originó
  User.hasMany(ModerationAction, { as: 'moderationActions', foreignKey: 'user_id', onDelete: 'CASCADE' });
  ModerationAction.belongsTo(User, { as: 'user', foreignKey: 'user_id', onDelete: 'CASCADE' });
  ModerationAction.belongsTo(User, { as: 'moderator', foreignKey: 'moderator_id', onDelete: 'SET NULL' });
  ModerationAction.belongsTo(Report, { as: 'report', foreignKey: 'report_id', onDelete: 'SET NULL' });
  // Imágenes del contenido del aviso (se conservan aunque el contenido se borre)
  ModerationAction.hasMany(ModerationActionImage, { as: 'actionImages', foreignKey: 'moderation_action_id', onDelete: 'CASCADE' });
  ModerationActionImage.belongsTo(ModerationAction, { as: 'action', foreignKey: 'moderation_action_id', onDelete: 'CASCADE' });
  ModerationActionImage.belongsTo(Image, { as: 'image', foreignKey: 'image_id', onDelete: 'CASCADE' });
  Image.hasMany(ModerationActionImage, { as: 'moderationImages', foreignKey: 'image_id', onDelete: 'CASCADE' });

  // users 1 ─ N user_groups (el creador = admin principal). RESTRICT: no se puede borrar un usuario que creó grupos.
  User.hasMany(UserGroup, { as: 'ownedGroups', foreignKey: 'created_by', onDelete: 'RESTRICT' });
  UserGroup.belongsTo(User, { as: 'owner', foreignKey: 'created_by', onDelete: 'RESTRICT' });

  // user_groups 1 ─ N group_members / users 1 ─ N group_members
  UserGroup.hasMany(GroupMember, { as: 'members', foreignKey: 'group_id', onDelete: 'CASCADE' });
  GroupMember.belongsTo(UserGroup, { as: 'group', foreignKey: 'group_id', onDelete: 'CASCADE' });
  User.hasMany(GroupMember, { as: 'groupMemberships', foreignKey: 'user_id', onDelete: 'CASCADE' });
  GroupMember.belongsTo(User, { as: 'user', foreignKey: 'user_id', onDelete: 'CASCADE' });

  // user_groups 1 ─ N group_messages / users 1 ─ N group_messages (el usuario de un mensaje es "sender")
  UserGroup.hasMany(GroupMessage, { as: 'messages', foreignKey: 'group_id', onDelete: 'CASCADE' });
  GroupMessage.belongsTo(UserGroup, { as: 'group', foreignKey: 'group_id', onDelete: 'CASCADE' });
  User.hasMany(GroupMessage, { as: 'groupMessages', foreignKey: 'user_id', onDelete: 'CASCADE' });
  GroupMessage.belongsTo(User, { as: 'sender', foreignKey: 'user_id', onDelete: 'CASCADE' });

  // user_groups 1 ─ N posts (group_id null = muro general). Borrar el grupo borra sus posts.
  UserGroup.hasMany(Post, { as: 'posts', foreignKey: 'group_id', onDelete: 'CASCADE' });
  Post.belongsTo(UserGroup, { as: 'group', foreignKey: 'group_id', onDelete: 'CASCADE' });

  // users 1 ─ N calendar_categories (quien la creó). RESTRICT: no se borra un usuario que creó categorías.
  User.hasMany(CalendarCategory, { as: 'calendarCategories', foreignKey: 'created_by', onDelete: 'RESTRICT' });
  CalendarCategory.belongsTo(User, { as: 'creator', foreignKey: 'created_by', onDelete: 'RESTRICT' });

  // calendar_categories 1 ─ N school_events (al borrar la categoría, el evento queda sin categoría)
  CalendarCategory.hasMany(SchoolEvent, { as: 'events', foreignKey: 'category_id', onDelete: 'SET NULL' });
  SchoolEvent.belongsTo(CalendarCategory, { as: 'category', foreignKey: 'category_id', onDelete: 'SET NULL' });

  // user_groups 1 ─ N school_events (null = evento escolar global). Borrar el grupo borra sus eventos.
  UserGroup.hasMany(SchoolEvent, { as: 'events', foreignKey: 'group_id', onDelete: 'CASCADE' });
  SchoolEvent.belongsTo(UserGroup, { as: 'group', foreignKey: 'group_id', onDelete: 'CASCADE' });

  // users 1 ─ N school_events (quien lo creó). RESTRICT: no se borra un usuario que creó eventos.
  User.hasMany(SchoolEvent, { as: 'createdEvents', foreignKey: 'created_by', onDelete: 'RESTRICT' });
  SchoolEvent.belongsTo(User, { as: 'creator', foreignKey: 'created_by', onDelete: 'RESTRICT' });

  // users 1 ─ N user_calendar / school_events 1 ─ N user_calendar (eventos agregados y tareas)
  User.hasMany(UserCalendar, { as: 'calendarEntries', foreignKey: 'user_id', onDelete: 'CASCADE' });
  UserCalendar.belongsTo(User, { as: 'user', foreignKey: 'user_id', onDelete: 'CASCADE' });
  SchoolEvent.hasMany(UserCalendar, { as: 'calendarEntries', foreignKey: 'event_id', onDelete: 'CASCADE' });
  UserCalendar.belongsTo(SchoolEvent, { as: 'event', foreignKey: 'event_id', onDelete: 'CASCADE' });

  // users 1 ─ N marketplace_posts (el usuario de un producto se llama "seller")
  User.hasMany(MarketplacePost, { as: 'products', foreignKey: 'user_id', onDelete: 'CASCADE' });
  MarketplacePost.belongsTo(User, { as: 'seller', foreignKey: 'user_id', onDelete: 'CASCADE' });

  // marketplace_categories 1 ─ N marketplace_posts (RESTRICT: no se borra una categoría con productos)
  MarketplaceCategory.hasMany(MarketplacePost, { as: 'products', foreignKey: 'category_id', onDelete: 'RESTRICT' });
  MarketplacePost.belongsTo(MarketplaceCategory, { as: 'category', foreignKey: 'category_id', onDelete: 'RESTRICT' });

  // marketplace_posts N ─ N images a través de marketplace_images
  MarketplacePost.belongsToMany(Image, {
    through: MarketplaceImage,
    as: 'images',
    foreignKey: 'marketplace_post_id',
    otherKey: 'image_id',
  });
  Image.belongsToMany(MarketplacePost, {
    through: MarketplaceImage,
    as: 'products',
    foreignKey: 'image_id',
    otherKey: 'marketplace_post_id',
  });
  // Acceso directo a la tabla intermedia (para cargar las imágenes de varios productos en una sola consulta)
  MarketplacePost.hasMany(MarketplaceImage, { as: 'productImages', foreignKey: 'marketplace_post_id', onDelete: 'CASCADE' });
  MarketplaceImage.belongsTo(MarketplacePost, { as: 'product', foreignKey: 'marketplace_post_id', onDelete: 'CASCADE' });
  MarketplaceImage.belongsTo(Image, { as: 'image', foreignKey: 'image_id', onDelete: 'CASCADE' });
  Image.hasMany(MarketplaceImage, { as: 'productImages', foreignKey: 'image_id', onDelete: 'CASCADE' });

  // marketplace_posts 1 ─ N marketplace_likes / users 1 ─ N marketplace_likes ("Me interesa")
  MarketplacePost.hasMany(MarketplaceLike, { as: 'likes', foreignKey: 'marketplace_post_id', onDelete: 'CASCADE' });
  MarketplaceLike.belongsTo(MarketplacePost, { as: 'product', foreignKey: 'marketplace_post_id', onDelete: 'CASCADE' });
  User.hasMany(MarketplaceLike, { as: 'productLikes', foreignKey: 'user_id', onDelete: 'CASCADE' });
  MarketplaceLike.belongsTo(User, { as: 'user', foreignKey: 'user_id', onDelete: 'CASCADE' });

  // marketplace_posts 1 ─ N marketplace_comments / users 1 ─ N marketplace_comments (el usuario se llama "author",
  // como en los comentarios de los posts)
  MarketplacePost.hasMany(MarketplaceComment, { as: 'comments', foreignKey: 'marketplace_post_id', onDelete: 'CASCADE' });
  MarketplaceComment.belongsTo(MarketplacePost, { as: 'product', foreignKey: 'marketplace_post_id', onDelete: 'CASCADE' });
  User.hasMany(MarketplaceComment, { as: 'productComments', foreignKey: 'user_id', onDelete: 'CASCADE' });
  MarketplaceComment.belongsTo(User, { as: 'author', foreignKey: 'user_id', onDelete: 'CASCADE' });
  MarketplaceComment.hasMany(MarketplaceComment, { as: 'replies', foreignKey: 'parent_id', onDelete: 'CASCADE' });
  MarketplaceComment.belongsTo(MarketplaceComment, { as: 'parent', foreignKey: 'parent_id', onDelete: 'CASCADE' });

  // marketplace_posts 1 ─ N conversations (desde qué producto se contactó; al borrarlo queda en null)
  MarketplacePost.hasMany(Conversation, { as: 'conversations', foreignKey: 'marketplace_post_id', onDelete: 'SET NULL' });
  Conversation.belongsTo(MarketplacePost, { as: 'marketplacePost', foreignKey: 'marketplace_post_id', onDelete: 'SET NULL' });

  // --- Deportes ---
  // courts 1 ─ N sports_games (si se borra la cancha, el partido queda sin cancha)
  Court.hasMany(SportsGame, { as: 'games', foreignKey: 'court_id', onDelete: 'SET NULL' });
  SportsGame.belongsTo(Court, { as: 'court', foreignKey: 'court_id', onDelete: 'SET NULL' });

  // users 1 ─ N sports_games (RESTRICT: no se borra un usuario que creó partidos)
  User.hasMany(SportsGame, { as: 'createdGames', foreignKey: 'created_by', onDelete: 'RESTRICT' });
  SportsGame.belongsTo(User, { as: 'creator', foreignKey: 'created_by', onDelete: 'RESTRICT' });

  // courts 1 ─ N court_reservations (borrar la cancha borra sus apartados)
  Court.hasMany(CourtReservation, { as: 'reservations', foreignKey: 'court_id', onDelete: 'CASCADE' });
  CourtReservation.belongsTo(Court, { as: 'court', foreignKey: 'court_id', onDelete: 'CASCADE' });

  // users 1 ─ N court_reservations (el solicitante se llama "requester"; quien la revisó, "reviewer")
  User.hasMany(CourtReservation, { as: 'courtReservations', foreignKey: 'user_id', onDelete: 'CASCADE' });
  CourtReservation.belongsTo(User, { as: 'requester', foreignKey: 'user_id', onDelete: 'CASCADE' });
  User.hasMany(CourtReservation, { as: 'reviewedReservations', foreignKey: 'reviewed_by', onDelete: 'SET NULL' });
  CourtReservation.belongsTo(User, { as: 'reviewer', foreignKey: 'reviewed_by', onDelete: 'SET NULL' });

  // sports_games 1 ─ 0..1 court_reservations (el apartado automático del partido; borrar el partido lo borra)
  SportsGame.hasOne(CourtReservation, { as: 'reservation', foreignKey: 'game_id', onDelete: 'CASCADE' });
  CourtReservation.belongsTo(SportsGame, { as: 'game', foreignKey: 'game_id', onDelete: 'CASCADE' });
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
  Image,
  PostImage,
  Friend,
  Notification,
  Conversation,
  Message,
  Report,
  Notice,
  SimulatedEmail,
  ModerationAction,
  ModerationActionImage,
  UserGroup,
  GroupMember,
  GroupMessage,
  CalendarCategory,
  SchoolEvent,
  UserCalendar,
  MarketplaceCategory,
  MarketplacePost,
  MarketplaceImage,
  MarketplaceLike,
  MarketplaceComment,
  Court,
  SportsGame,
  CourtReservation,
};
