const mongoose = require("mongoose");

// A player's character. One player can have several.
const stat = { type: Number, min: 0, max: 99, default: null };

const VanguardianSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },

    name: { type: String, required: true, trim: true, maxlength: 80 },

    // "/uploads/avatars/<random>.jpg", or empty until a picture is uploaded.
    avatar: { type: String, default: "" },

    branchLevel: { type: String, default: "", maxlength: 200 },
    homeEcoregion: { type: String, default: "", maxlength: 200 },
    education: { type: String, default: "", maxlength: 200 },
    culturesLanguages: { type: String, default: "", maxlength: 200 },

    stats: {
      knowledge: stat,
      persuasion: stat,
      influence: stat,
      intelligence: stat,
      intuition: stat,
      consciousness: stat,
      sensing: stat,
      physique: stat,
      wellness: stat,
      reputation: stat,
      resources: stat,
    },

    academy: { type: String, default: "", maxlength: 200 },
    alliance: { type: String, default: "", maxlength: 200 },
    staffDescription: { type: String, default: "", maxlength: 2000 },
    missionsAccomplished: { type: String, default: "", maxlength: 2000 },
    ancestorAccomplishments: { type: String, default: "", maxlength: 2000 },
    otherInformation: { type: String, default: "", maxlength: 2000 },

    // Other approved members of the owner's club can read this Vanguardian only when true.
    sharedWithClub: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Vanguardian", VanguardianSchema);
