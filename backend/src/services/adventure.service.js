const mongoose = require("mongoose");

const User = require("../models/User");
const Adventure = require("../models/Adventure");
const AdventureAccess = require("../models/AdventureAccess");
const { adventureCode } = require("../utils/adventureCodes");
const { isAdminUser } = require("../utils/admin");
const { isObjectId } = require("../utils/validate");
const { httpError, sameId } = require("./club.service");
const scenarioPins = require("../data/scenarioPins");
const scenarioText = require("../data/scenarioText");
const notifications = require("./notification.service");

/** An Adventure Code stops working after this long even if the Game Mentor forgets to end it. */
const SESSION_HOURS = 12;

const isLive = (access, now = new Date()) =>
  !!access.sessionCode && access.sessionExpiresAt > now;

const inClubOf = (user, owner) =>
  !!(user && owner && owner.clubCode && user.clubApproved && user.clubCode === owner.clubCode);

/**
 * May this user play right now? The Game Mentor who bought the adventure always may. Anyone
 * else needs to have entered the running Adventure Code and still be in that Mentor's club.
 */
const canPlay = (access, user, owner) =>
  sameId(access.owner, user._id) ||
  (isLive(access) &&
    access.sessionPlayers.some((p) => sameId(p, user._id)) &&
    inClubOf(user, owner));

const ownersOf = async (accesses) => {
  const owners = await User.find({ _id: mongoose.trusted({ $in: accesses.map((a) => a.owner) }) });
  return new Map(owners.map((o) => [String(o._id), o]));
};

/* ===================== CATALOGUE ===================== */

/**
 * The adventures listed in the app: published entries that have a slug (eq1, eq2, ...),
 * each with what this user may do: "play", "view" or "none".
 */
const listCatalogue = async (userId) => {
  const [adventures, user, accesses] = await Promise.all([
    Adventure.find({
      slug: mongoose.trusted({ $exists: true, $ne: null }),
      isPublished: true,
    }).sort({ order: 1, createdAt: 1 }),
    User.findById(userId),
    AdventureAccess.find({ players: userId }),
  ]);
  const owners = await ownersOf(accesses);
  const admin = isAdminUser(user);

  const levelFor = (adventure) => {
    if (admin) return "play"; // admins manage the map's content
    const mine = accesses.filter((a) => sameId(a.adventure, adventure._id));
    if (user && mine.some((a) => canPlay(a, user, owners.get(String(a.owner))))) return "play";
    return mine.length ? "view" : "none";
  };

  return adventures.map((a) => ({
    id: a._id,
    slug: a.slug,
    title: a.title,
    subtitle: a.subtitle || "",
    unlocked: a.unlocked !== false,
    requiresGM: a.requiresGM === true,
    access: levelFor(a),
  }));
};

const assertOpen = (adventure) => {
  if (!adventure || adventure.isPublished === false) throw httpError(404, "Adventure not found");
  if (adventure.unlocked === false) throw httpError(400, "This adventure is not open yet");
};

/* ===================== MY ADVENTURES ===================== */

const summarize = (access, adventure, user, ownerUser) => {
  const owner = sameId(access.owner, user._id);
  const live = isLive(access);

  return {
    id: access._id,
    adventure: {
      id: adventure._id,
      title: adventure.title,
      subtitle: adventure.subtitle || "",
    },
    role: owner ? "owner" : "player",
    playerCount: access.players.length,
    sessionActive: live,
    sessionNumber: access.sessionNumber || 0,
    canPlay: canPlay(access, user, ownerUser),
    // Only the Game Mentor who bought the adventure sees (and can hand out) the codes.
    ...(owner && {
      gmCode: access.accessCode,
      isActive: access.isActive,
      adventureCode: live ? access.sessionCode : null,
      sessionExpiresAt: live ? access.sessionExpiresAt : null,
    }),
  };
};

/** Adventures I own or have joined, newest activity first. */
const listMine = async (userId) => {
  const [user, list] = await Promise.all([
    User.findById(userId),
    AdventureAccess.find({ players: userId })
      .sort({ updatedAt: -1 })
      .populate("adventure", "title subtitle"),
  ]);
  if (!user) throw httpError(404, "User not found");
  const owners = await ownersOf(list);

  return list
    .filter((a) => a.adventure)
    .map((a) => summarize(a, a.adventure, user, owners.get(String(a.owner))));
};

/* ===================== REDEEMING CODES ===================== */

/**
 * Redeems a code.
 *  - An Adventure Code (temporary) lets the user play the running session.
 *  - A GM code (permanent) lets the user view the adventure.
 * Both work only for the Game Mentor who bought it and approved members of their club.
 * Unknown, expired and paused codes all answer "Invalid code" so a code's state isn't revealed.
 */
const redeemCode = async (userId, code) => {
  const value = String(code).trim().toUpperCase();

  const bySession = await AdventureAccess.findOne({
    sessionCode: value,
    sessionExpiresAt: mongoose.trusted({ $gt: new Date() }),
  });
  const access = bySession || (await AdventureAccess.findOne({ accessCode: value, isActive: true }));
  if (!access) throw httpError(404, "Invalid code");

  const [user, owner] = await Promise.all([User.findById(userId), User.findById(access.owner)]);
  if (!user) throw httpError(404, "User not found");
  if (!sameId(access.owner, userId) && !inClubOf(user, owner)) {
    throw httpError(403, "Only approved members of this Game Mentor's club can join this adventure");
  }

  const adventure = await Adventure.findById(access.adventure);
  assertOpen(adventure);

  // $addToSet makes joining idempotent. Matching on the code again means a session that
  // ended a moment ago is not joined.
  const updated = await AdventureAccess.findOneAndUpdate(
    bySession ? { _id: access._id, sessionCode: value } : { _id: access._id },
    { $addToSet: bySession ? { players: userId, sessionPlayers: userId } : { players: userId } },
    { new: true }
  );
  if (!updated) throw httpError(404, "Invalid code");

  return {
    group: summarize(updated, adventure, user, owner),
    adventure,
    grants: bySession ? "play" : "view",
  };
};

/* ===================== OWNER CONTROLS ===================== */

const loadOwned = async (userId, id) => {
  if (!isObjectId(id)) throw httpError(400, "Invalid adventure id");
  const access = await AdventureAccess.findById(id);
  if (!access || !sameId(access.owner, userId)) throw httpError(404, "Adventure not found");
  return access;
};

/** Saves a freshly generated code into `field`, retrying if someone else already holds it. */
const saveWithNewCode = async (access, field, makeCode) => {
  for (let attempt = 0; attempt < 5; attempt++) {
    access[field] = makeCode();
    try {
      await access.save();
      return;
    } catch (err) {
      if (!(err.code === 11000 && err.keyPattern && err.keyPattern[field])) throw err;
    }
  }
  throw httpError(500, "Could not create a new code, please try again");
};

/** Replaces the GM code: the old one stops working, people who already joined stay. */
const rotateGmCode = async (userId, id) => {
  const access = await loadOwned(userId, id);
  const adventure = await Adventure.findById(access.adventure);
  assertOpen(adventure);
  await saveWithNewCode(access, "accessCode", () => adventureCode(adventure, 8));
};

/** Gives expired sessions' codes back, so they can be issued again. */
const releaseExpiredCodes = () =>
  AdventureAccess.updateMany(
    { sessionExpiresAt: mongoose.trusted({ $lt: new Date() }) },
    { $unset: { sessionCode: 1, sessionExpiresAt: 1 }, $set: { sessionPlayers: [] } }
  );

/**
 * Starts (or resumes) play with a new Adventure Code. The group, its members and its
 * history stay; only the code is new, and players have to enter it.
 */
const startSession = async (userId, id) => {
  await releaseExpiredCodes();
  const access = await loadOwned(userId, id);
  const adventure = await Adventure.findById(access.adventure);
  assertOpen(adventure);

  access.sessionExpiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000);
  access.sessionPlayers = [];
  access.sessionNumber = (access.sessionNumber || 0) + 1;
  await saveWithNewCode(access, "sessionCode", () => adventureCode(adventure, 6));
};

/** Ends today's session: the Adventure Code stops working. */
const endSession = async (userId, id) => {
  const access = await loadOwned(userId, id);
  const players = access.sessionPlayers;
  access.sessionCode = undefined;
  access.sessionExpiresAt = undefined;
  access.sessionPlayers = [];
  await access.save();

  await notifications.notify(players, {
    type: "session_ended",
    title: "Today's session has ended",
    body: "Your Game Mentor will give you a new Adventure Code when you play again.",
    data: { adventureId: String(access.adventure) },
  });
};

const setActive = async (userId, id, isActive) => {
  if (typeof isActive !== "boolean") throw httpError(400, "isActive must be true or false");
  const access = await loadOwned(userId, id);
  access.isActive = isActive;
  await access.save();
};

/* ===================== MAP SCENARIOS ===================== */

const pinsFor = (adventure) => scenarioPins[adventure.slug] || [];
const pinCodes = (adventure) => pinsFor(adventure).map((p) => p.data.code);

/**
 * What this user's map shows. The Game Mentor (and admins) get every pin and which of them are
 * switched on. A player who may play gets only the switched-on pins, so a scenario the Game
 * Mentor has not opened never reaches their device.
 */
const mapFor = async (userId, adventureId) => {
  if (!isObjectId(adventureId)) throw httpError(400, "Invalid adventure id");
  const [adventure, user] = await Promise.all([
    Adventure.findById(adventureId),
    User.findById(userId),
  ]);
  if (!adventure || adventure.isPublished === false || !user) throw httpError(404, "Adventure not found");

  const pins = pinsFor(adventure);
  const owned = await AdventureAccess.findOne({ adventure: adventure._id, owner: userId });
  if (owned) {
    const on = new Set(owned.revealedScenarios);
    return {
      role: "gm",
      accessId: owned._id,
      pins: pins.map((p) => ({ ...p, revealed: on.has(p.data.code) })),
    };
  }
  if (isAdminUser(user)) {
    return { role: "admin", pins: pins.map((p) => ({ ...p, revealed: true })) };
  }

  const joined = await AdventureAccess.find({ adventure: adventure._id, players: userId });
  const owners = await ownersOf(joined);
  const access = joined.find((a) => canPlay(a, user, owners.get(String(a.owner))));
  if (!access) throw httpError(403, "Enter your Game Mentor's Adventure Code to play");

  const on = new Set(access.revealedScenarios);
  return {
    role: "player",
    pins: pins.filter((p) => on.has(p.data.code)).map((p) => ({ ...p, revealed: true })),
  };
};

/**
 * The text for one scenario. Follows the same rules as the map: a player gets it only while the
 * Game Mentor has the scenario switched on, and only the Game Mentor (and admins) receive the
 * GM notes with the secrets and task difficulties.
 */
const scenarioDetailFor = async (userId, adventureId, code) => {
  const map = await mapFor(userId, adventureId);
  const pin = map.pins.find((p) => p.data.code === code);
  if (!pin) throw httpError(404, "Scenario not found");

  const adventure = await Adventure.findById(adventureId);
  const text = (scenarioText[adventure.slug] || {})[code];
  if (!text) throw httpError(404, "No text for this scenario yet");

  const detail = { code, scene: text.scene, people: text.people, clues: text.clues };
  if (map.role === "gm" || map.role === "admin") detail.gmNotes = text.gmNotes;
  return detail;
};

/** The Game Mentor switches one scenario on or off for the players. */
const setScenarioVisible = async (userId, id, code, visible) => {
  if (typeof visible !== "boolean") throw httpError(400, "visible must be true or false");
  const access = await loadOwned(userId, id);
  const adventure = await Adventure.findById(access.adventure);
  if (!pinCodes(adventure).includes(code)) throw httpError(404, "Scenario not found");

  const set = new Set(access.revealedScenarios);
  const changed = set.has(code) !== visible;
  if (visible) set.add(code);
  else set.delete(code);
  access.revealedScenarios = [...set];
  await access.save();

  // The group playing right now is told what the Game Mentor just did.
  if (changed) {
    const pin = pinsFor(adventure).find((p) => p.data.code === code);
    await notifications.notify(access.sessionPlayers, {
      type: visible ? "scenario_on" : "scenario_off",
      title: visible ? `Scenario ${code} is now enabled` : `Scenario ${code} was switched off`,
      body: pin ? pin.data.title : "",
      data: { code, adventureId: String(access.adventure) },
    });
  }
};

module.exports = {
  mapFor,
  scenarioDetailFor,
  setScenarioVisible,
  listCatalogue,
  listMine,
  redeemCode,
  rotateGmCode,
  startSession,
  endSession,
  setActive,
};
