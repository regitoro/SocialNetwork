const notificationsService = require('../service/notifications.service');
const { asyncHandler } = require('../libs/errors');
const { readPositiveInt, readPagination } = require('../libs/validators');

// GET /notifications?cursor=&limit= → { notifications, nextCursor }
const getNotifications = asyncHandler(async (req, res) => {
  const result = await notificationsService.getNotifications(req.user.id, readPagination(req.query));
  res.json(result);
});

// GET /notifications/unread-count → { unread_count }
const getUnreadCount = asyncHandler(async (req, res) => {
  res.json({ unread_count: await notificationsService.getUnreadCount(req.user.id) });
});

// PATCH /notifications/read-all → { unread_count }
const markAllAsRead = asyncHandler(async (req, res) => {
  res.json(await notificationsService.markAllAsRead(req.user.id));
});

// PATCH /notifications/:id/read → { unread_count }
const markAsRead = asyncHandler(async (req, res) => {
  res.json(await notificationsService.markAsRead(req.user.id, readPositiveInt(req.params.id, 'El id')));
});

module.exports = { getNotifications, getUnreadCount, markAllAsRead, markAsRead };
