const User = require("../models/User");
const Vanguardian = require("../models/Vanguardian");
const { isObjectId } = require("../utils/validate");
const { saveAvatarImage, deleteAvatarByUrl } = require("../utils/imageUpload");
const { httpError, sameId, loadMyClub, roleIn } = require("./club.service");

const MAX_VANGUARDIANS = 5;

const SHORT_TEXT = ["branchLevel", "homeEcoregion", "education", "culturesLanguages", "academy", "alliance"];
const LONG_TEXT = ["staffDescription", "missionsAccomplished", "ancestorAccomplishments", "otherInformation"];
const STAT_NAMES = [
  "knowledge", "persuasion", "influence", "intelligence", "intuition", "consciousness",
  "sensing", "physique", "wellness", "reputation", "resources",
];
const LIMITS = { short: 200, long: 2000, name: 80 };

const serialize = (v, { forOwner }) => ({
  id: v._id,
  name: v.name,
  avatar: v.avatar,
  ...Object.fromEntries([...SHORT_TEXT, ...LONG_TEXT].map((f) => [f, v[f] || ""])),
  stats: Object.fromEntries(STAT_NAMES.map((s) => [s, v.stats && v.stats[s] != null ? v.stats[s] : null])),
  ...(forOwner && { sharedWithClub: !!v.sharedWithClub }),
});

const textOf = (value, field, max) => {
  if (typeof value !== "string") throw httpError(400, `${field} must be text`);
  const text = value.trim();
  if (text.length > max) throw httpError(400, `${field} must be at most ${max} characters`);
  return text;
};

// An empty box means "not set"; anything else must be a whole number from 0 to 99.
const statOf = (value, field) => {
  if (value === null || value === "") return null;
  const n = typeof value === "string" && /^\d{1,2}$/.test(value) ? Number(value) : value;
  if (!Number.isInteger(n) || n < 0 || n > 99) throw httpError(400, `${field} must be a whole number from 0 to 99`);
  return n;
};

const loadOwned = async (userId, id) => {
  if (!isObjectId(id)) throw httpError(404, "Vanguardian not found");
  const v = await Vanguardian.findById(id);
  // Same answer for "missing" and "someone else's" so ids cannot be probed.
  if (!v || !sameId(v.owner, userId)) throw httpError(404, "Vanguardian not found");
  return v;
};

const listMine = async (userId) => {
  const all = await Vanguardian.find({ owner: userId }).sort({ createdAt: 1 });
  return all.map((v) => serialize(v, { forOwner: true }));
};

const create = async (userId, { name }) => {
  const clean = textOf(name, "name", LIMITS.name);
  if (!clean) throw httpError(400, "A Vanguardian needs a name");
  if ((await Vanguardian.countDocuments({ owner: userId })) >= MAX_VANGUARDIANS) {
    throw httpError(400, `You can have at most ${MAX_VANGUARDIANS} Vanguardians`);
  }
  return serialize(await Vanguardian.create({ owner: userId, name: clean }), { forOwner: true });
};

const update = async (userId, id, body) => {
  const v = await loadOwned(userId, id);
  const b = body || {};

  if (b.name !== undefined) {
    const name = textOf(b.name, "name", LIMITS.name);
    if (!name) throw httpError(400, "A Vanguardian needs a name");
    v.name = name;
  }
  for (const f of SHORT_TEXT) if (b[f] !== undefined) v[f] = textOf(b[f], f, LIMITS.short);
  for (const f of LONG_TEXT) if (b[f] !== undefined) v[f] = textOf(b[f], f, LIMITS.long);

  if (b.stats !== undefined) {
    if (!b.stats || typeof b.stats !== "object" || Array.isArray(b.stats)) {
      throw httpError(400, "stats must be an object");
    }
    for (const s of STAT_NAMES) if (b.stats[s] !== undefined) v.stats[s] = statOf(b.stats[s], s);
  }

  if (b.sharedWithClub !== undefined) {
    if (typeof b.sharedWithClub !== "boolean") throw httpError(400, "sharedWithClub must be true or false");
    v.sharedWithClub = b.sharedWithClub;
  }

  await v.save();
  return serialize(v, { forOwner: true });
};

const remove = async (userId, id) => {
  const v = await loadOwned(userId, id);
  await v.deleteOne();
  await deleteAvatarByUrl(v.avatar);
};

const setAvatar = async (userId, id, file) => {
  const v = await loadOwned(userId, id);
  const { url } = await saveAvatarImage(file);
  const old = v.avatar;
  v.avatar = url;
  await v.save();
  await deleteAvatarByUrl(old);
  return serialize(v, { forOwner: true });
};

/** True when `viewerId` and `ownerId` are both approved members of the same club. */
const sharesClub = async (viewerId, ownerId) => {
  const { club, role } = await loadMyClub(viewerId);
  if (!club || role === "pending") return false;
  const theirRole = roleIn(club, ownerId);
  return Boolean(theirRole) && theirRole !== "pending";
};

/** One Vanguardian: always for its owner, otherwise only if shared with a club mate. */
const getFor = async (viewerId, id) => {
  if (!isObjectId(id)) throw httpError(404, "Vanguardian not found");
  const v = await Vanguardian.findById(id);
  if (!v) throw httpError(404, "Vanguardian not found");

  if (sameId(v.owner, viewerId)) return serialize(v, { forOwner: true });
  if (v.sharedWithClub && (await sharesClub(viewerId, v.owner))) return serialize(v, { forOwner: false });
  throw httpError(404, "Vanguardian not found");
};

/**
 * What a club mate has shared: their Player Profile (if shared) and their shared Vanguardians.
 * Age, gender, race and email are never part of it.
 */
const sharedBy = async (viewerId, targetId) => {
  if (!isObjectId(targetId)) throw httpError(404, "Player not found");
  if (!sameId(viewerId, targetId) && !(await sharesClub(viewerId, targetId))) {
    throw httpError(404, "Player not found");
  }

  const u = await User.findById(targetId);
  if (!u) throw httpError(404, "Player not found");

  const scores = u.suScore && u.suScore.categoryScores;
  const player = u.sharedWithClub || sameId(viewerId, targetId)
    ? {
        id: u._id,
        name: [u.firstName, u.lastName].filter(Boolean).join(" ") || u.username || "Player",
        username: u.username || null,
        avatar: u.avatar,
        aboutMe: (u.profile && u.profile.aboutMe) || "",
        language: (u.profile && u.profile.language) || "",
        location: (u.profile && u.profile.location) || "",
        discord: (u.profile && u.profile.discord) || "",
        level: u.level,
        suScore: {
          total: (u.suScore && u.suScore.totalScore) || 0,
          categoryScores: scores && typeof scores.toObject === "function" ? scores.toObject() : scores || {},
        },
      }
    : null;

  const shared = await Vanguardian.find({ owner: targetId, sharedWithClub: true }).sort({ createdAt: 1 });

  return {
    name: [u.firstName, u.lastName].filter(Boolean).join(" ") || u.username || "Player",
    username: u.username || null,
    player,
    vanguardians: shared.map((v) => serialize(v, { forOwner: false })),
  };
};

module.exports = {
  MAX_VANGUARDIANS,
  listMine,
  create,
  update,
  remove,
  setAvatar,
  getFor,
  sharedBy,
};
