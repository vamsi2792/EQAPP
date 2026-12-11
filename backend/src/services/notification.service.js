const mongoose = require("mongoose");

const Notification = require("../models/Notification");
const chat = require("./chat.service");
const { isObjectId } = require("../utils/validate");

const serialize = (n) => ({
  id: n._id,
  type: n.type,
  title: n.title,
  body: n.body,
  data: n.data || {},
  read: !!n.readAt,
  createdAt: n.createdAt,
});

/**
 * Tells these players something happened: stores it, and pushes it to any device that is
 * connected right now. Never throws, because the thing that happened has already been done
 * and a failed notification must not turn it into an error.
 */
const notify = async (userIds, { type, title, body = "", data = {} }) => {
  try {
    const ids = [...new Set((userIds || []).map(String))];
    if (ids.length === 0) return;

    const docs = await Notification.insertMany(ids.map((user) => ({ user, type, title, body, data })));

    const { emitToUser } = require("../socket"); // loaded late: socket.js needs the chat service
    for (const doc of docs) emitToUser(doc.user, "notification:new", { notification: serialize(doc) });
  } catch (err) {
    console.error("Notification failed:", err.message);
  }
};

const list = async (userId, limit = 50) => {
  const rows = await Notification.find({ user: userId })
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(Number(limit) || 50, 1), 100));
  return rows.map(serialize);
};

/** The two numbers the app shows as badges. */
const summary = async (userId) => {
  const [unreadNotifications, unreadMessages] = await Promise.all([
    Notification.countDocuments({ user: userId, readAt: null }),
    chat.totalUnread(userId),
  ]);
  // userId lets the app tell its own chat messages from other people's.
  return { unreadNotifications, unreadMessages, userId: String(userId) };
};

/** Marks the given notifications (or all of them) as read. Only the owner's are touched. */
const markRead = async (userId, { ids, all } = {}) => {
  const filter = { user: userId, readAt: null };

  if (!all) {
    if (!Array.isArray(ids) || ids.length === 0 || !ids.every(isObjectId)) {
      const err = new Error("ids must be a list of notification ids, or all must be true");
      err.status = 400;
      throw err;
    }
    filter._id = mongoose.trusted({ $in: ids });
  }

  await Notification.updateMany(filter, { readAt: new Date() });
};

module.exports = { notify, list, summary, markRead };
