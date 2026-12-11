const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/auth.middleware");
const notifications = require("../services/notification.service");

router.use(authMiddleware);

const fail = (res, err, fallback) => {
  if (err.status) return res.status(err.status).json({ message: err.message });
  console.error(fallback, err.message);
  return res.status(500).json({ message: fallback });
};

// The list, plus the unread counts for the badges.
router.get("/", async (req, res) => {
  try {
    const [items, counts] = await Promise.all([
      notifications.list(req.user.userId, req.query.limit),
      notifications.summary(req.user.userId),
    ]);
    res.json({ items, ...counts });
  } catch (err) {
    fail(res, err, "Failed to load notifications");
  }
});

// Only the badge numbers (cheap; the app asks on start and after changes).
router.get("/summary", async (req, res) => {
  try {
    res.json(await notifications.summary(req.user.userId));
  } catch (err) {
    fail(res, err, "Failed to load notification counts");
  }
});

router.post("/read", async (req, res) => {
  try {
    await notifications.markRead(req.user.userId, req.body);
    res.json(await notifications.summary(req.user.userId));
  } catch (err) {
    fail(res, err, "Failed to update notifications");
  }
});

module.exports = router;
