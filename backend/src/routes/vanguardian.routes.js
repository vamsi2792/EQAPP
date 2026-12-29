const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/auth.middleware");
const { receiveAvatar } = require("../utils/imageUpload");
const vanguardians = require("../services/vanguardian.service");

// Service errors carry an HTTP status; anything else is an unexpected failure.
const fail = (res, err, fallback) => {
  if (err.status) return res.status(err.status).json({ message: err.message });
  console.error(fallback, err.message);
  return res.status(500).json({ message: fallback });
};

/* ===================== MY VANGUARDIANS ===================== */
router.get("/", authMiddleware, async (req, res) => {
  try {
    res.json(await vanguardians.listMine(req.user.userId));
  } catch (err) {
    fail(res, err, "Failed to load your Vanguardians");
  }
});

router.post("/", authMiddleware, async (req, res) => {
  try {
    res.status(201).json(await vanguardians.create(req.user.userId, req.body || {}));
  } catch (err) {
    fail(res, err, "Failed to create the Vanguardian");
  }
});

/* ===================== WHAT A CLUB MATE SHARES ===================== */
// Declared before "/:id" so "of" is never taken for an id.
router.get("/of/:userId", authMiddleware, async (req, res) => {
  try {
    res.json(await vanguardians.sharedBy(req.user.userId, req.params.userId));
  } catch (err) {
    fail(res, err, "Failed to load the shared profile");
  }
});

/* ===================== ONE VANGUARDIAN ===================== */
router.get("/:id", authMiddleware, async (req, res) => {
  try {
    res.json(await vanguardians.getFor(req.user.userId, req.params.id));
  } catch (err) {
    fail(res, err, "Failed to load the Vanguardian");
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  try {
    res.json(await vanguardians.update(req.user.userId, req.params.id, req.body));
  } catch (err) {
    fail(res, err, "Failed to save the Vanguardian");
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    await vanguardians.remove(req.user.userId, req.params.id);
    res.json({ message: "Vanguardian deleted" });
  } catch (err) {
    fail(res, err, "Failed to delete the Vanguardian");
  }
});

router.post("/:id/avatar", authMiddleware, receiveAvatar, async (req, res) => {
  try {
    res.json(await vanguardians.setAvatar(req.user.userId, req.params.id, req.file));
  } catch (err) {
    fail(res, err, "Failed to save the picture");
  }
});

module.exports = router;
