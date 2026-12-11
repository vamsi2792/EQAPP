const mongoose = require("mongoose");

const AdventureAccessSchema = new mongoose.Schema(
  {
    adventure: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Adventure",
      required: true,
    },

    // 👑 GM who owns this code
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // GM code: permanent. The Game Mentor shares it with approved club members, and it lets
    // them view the adventure. It does not let them play.
    accessCode: {
      type: String,
      required: true,
      unique: true,
    },

    // Adventure Code: temporary, needed to play. Present only while a session is running;
    // sparse so that finished sessions free their code for anyone to be given again.
    sessionCode: { type: String, unique: true, sparse: true },
    sessionExpiresAt: { type: Date },
    // Who has entered the running session's code. Emptied when the session ends.
    sessionPlayers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    // How many sessions this group has started, so a resumed game is recognisable.
    sessionNumber: { type: Number, default: 0 },

    // Map scenarios (by code, e.g. "A", "A1") the Game Mentor has switched on for the players.
    // It survives across sessions, so a resumed game keeps the scenarios already visited.
    revealedScenarios: [{ type: String }],

    // 👥 Players using this adventure
    players: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    // ⏱️ Optional expiry
    expiresAt: {
      type: Date,
      default: null,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("AdventureAccess", AdventureAccessSchema);