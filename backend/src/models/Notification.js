const mongoose = require("mongoose");

// Old notifications clear themselves out.
const KEEP_DAYS = 60;

/**
 * Something that happened that one player should hear about: a request to join their club,
 * an approval, a scenario their Game Mentor switched on. Chat messages are not stored here;
 * they have their own unread counts.
 */
const NotificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    type: {
      type: String,
      required: true,
      enum: [
        "club_request",
        "club_approved",
        "club_declined",
        "scenario_on",
        "scenario_off",
        "session_ended",
      ],
    },

    title: { type: String, required: true, maxlength: 120 },
    body: { type: String, default: "", maxlength: 300 },

    // What the app needs to open the right screen (a user id, a scenario code, ...).
    data: { type: mongoose.Schema.Types.Mixed, default: {} },

    readAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now, expires: KEEP_DAYS * 24 * 60 * 60 },
  },
  { versionKey: false }
);

NotificationSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", NotificationSchema);
