// Adventure purchases (Stripe webhook), the two codes, and redeeming them, against an
// in-memory MongoDB.
process.env.AUTH_RATE_LIMIT_MAX = "1000";
process.env.TEST_PURCHASES = "true";
process.env.CODE_RATE_LIMIT_MAX = "1000";
process.env.GLOBAL_RATE_LIMIT_MAX = "100000";

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const { lastOtpFor } = require("./mockEmail");
const { start } = require("./helpers");
const { sendCheckout, sign } = require("./stripe");

const User = require("../src/models/User");
const Adventure = require("../src/models/Adventure");
const AdventureAccess = require("../src/models/AdventureAccess");
const Purchase = require("../src/models/Purchase");

let mongod;
let api;
let eq1; // requires a Game Mentor
let eq2; // "Coming Soon"
let eq3; // open to anyone, does not make the buyer a Game Mentor

const bearer = (token) => ({ authorization: `Bearer ${token}` });
const json = (res) => res.json();

const registerUser = async (email, password = "password123") => {
  const username = email.split("@")[0];
  let res = await api.post("/api/auth/signup", {
    firstName: "Test",
    lastName: username,
    username,
    email,
    password,
  });
  assert.equal(res.status, 201, "signup");
  res = await api.post("/api/auth/verify-email", { email, otp: lastOtpFor(email) });
  assert.equal(res.status, 200, "verify");
  res = await api.post("/api/auth/login", { email, password });
  const body = await json(res);
  return { id: body.user.id, token: body.token };
};

let sessionCounter = 0;
const checkout = (user, metadata, extra = {}) =>
  sendCheckout(api, {
    id: `cs_${++sessionCounter}`,
    client_reference_id: user.id,
    metadata,
    ...extra,
  });

const buyAdventure = (user, slug) => checkout(user, { kind: "adventure", adventureSlug: slug });
const accessOf = (user, adventure) =>
  AdventureAccess.findOne({ owner: user.id, adventure: adventure._id });

const enter = (me, code) => api.post("/api/adventures/enter-code", { code }, bearer(me.token));
const session = (me, id, action) =>
  api.post(`/api/adventures/mine/${id}/session/${action}`, {}, bearer(me.token));
const mineOf = async (me) => json(await api.get("/api/adventures/mine", bearer(me.token)));
const levelOf = async (me) =>
  (await json(await api.get("/api/adventures", bearer(me.token)))).find((a) => a.slug === "eq1").access;

// A Game Mentor (bought eq1) with a club, plus an approved member of it.
const makeClubWithMember = async (tag) => {
  const gm = await registerUser(`gm${tag}@example.com`);
  await checkout(gm, { kind: "membership" });
  assert.equal((await buyAdventure(gm, "eq1")).status, 200);

  let res = await api.post("/api/club/create", { clubName: `Club ${tag}` }, bearer(gm.token));
  assert.equal(res.status, 200);
  const club = await json(res);

  const member = await registerUser(`member${tag}@example.com`);
  await checkout(member, { kind: "membership" });
  res = await api.post("/api/club/join", { clubCode: club.clubCode }, bearer(member.token));
  assert.equal(res.status, 200);
  res = await api.post("/api/club/approve", { memberId: member.id }, bearer(gm.token));
  assert.equal(res.status, 200);

  return { gm, member, club };
};

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await User.init();
  await AdventureAccess.init();
  await Adventure.init();
  await Purchase.init();
  api = await start();

  eq1 = await Adventure.create({
    slug: "eq1",
    title: "Adventure 1",
    subtitle: "Hudson River",
    unlocked: true,
    requiresGM: true,
    order: 1,
  });
  eq2 = await Adventure.create({
    slug: "eq2",
    title: "Adventure 2",
    subtitle: "Coming Soon",
    unlocked: false,
    order: 2,
  });
  eq3 = await Adventure.create({ slug: "eq3", title: "Adventure 3", unlocked: true, order: 3 });
  // An old sample adventure (no slug) and an unpublished one must not be listed.
  await Adventure.create({ title: "Old sample", location: { latitude: 1, longitude: 2 } });
  await Adventure.create({ slug: "hidden", title: "Hidden", isPublished: false, order: 4 });
});

test.after(async () => {
  await api.close();
  await mongoose.disconnect();
  await mongod.stop();
});

/* ===================== CATALOGUE ===================== */

test("the adventure list holds only published catalogue entries, in order", async () => {
  const player = await registerUser("catplayer@example.com");
  const res = await api.get("/api/adventures", bearer(player.token));
  assert.equal(res.status, 200);
  const list = await json(res);

  assert.deepEqual(list.map((a) => a.slug), ["eq1", "eq2", "eq3"]);
  assert.equal(list[0].requiresGM, true);
  assert.equal(list[1].unlocked, false);
  assert.equal(list[2].requiresGM, false);
});

test("codes can no longer be created for free in the app", async () => {
  const user = await registerUser("freeloader@example.com");
  for (const path of ["/codes", "/purchase"]) {
    const res = await api.post(
      `/api/adventures${path}`,
      { adventureId: String(eq1._id) },
      bearer(user.token)
    );
    assert.ok([403, 404].includes(res.status), `${path} -> ${res.status}`);
  }
  assert.equal(await AdventureAccess.countDocuments({ owner: user.id }), 0);
});

/* ===================== WEBHOOK ===================== */

test("the webhook rejects a bad or missing signature, and replays", async () => {
  const user = await registerUser("badsig@example.com");
  const session = { id: "cs_bad", client_reference_id: user.id, metadata: { kind: "membership" } };

  let res = await sendCheckout(api, session, { secret: "whsec_wrong" });
  assert.equal(res.status, 400);
  res = await sendCheckout(api, session, { header: "t=1,v1=00" });
  assert.equal(res.status, 400);

  // An old timestamp is a replay and is refused even with the right secret.
  const body = JSON.stringify({ type: "checkout.session.completed", data: { object: session } });
  res = await fetch(`${api.base}/api/payments/stripe/webhook`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "stripe-signature": sign(body, "whsec_test", 1000),
    },
    body,
  });
  assert.equal(res.status, 400);

  assert.equal((await User.findById(user.id)).membershipActive, false);
});

test("a paid membership makes the buyer a member, and is safe to repeat", async () => {
  const user = await registerUser("payer@example.com");
  assert.equal((await User.findById(user.id)).accountType, "registrant");

  const session = {
    id: "cs_member_once",
    client_reference_id: user.id,
    metadata: { kind: "membership" },
  };
  assert.equal((await sendCheckout(api, session)).status, 200);
  assert.equal((await sendCheckout(api, session)).status, 200); // Stripe retry

  const doc = await User.findById(user.id);
  assert.equal(doc.accountType, "member");
  assert.equal(doc.membershipActive, true);
  assert.equal(await Purchase.countDocuments({ sessionId: "cs_member_once" }), 1);
});

test("an unpaid session changes nothing", async () => {
  const user = await registerUser("unpaid@example.com");
  const res = await checkout(user, { kind: "membership" }, { payment_status: "unpaid" });
  assert.equal(res.status, 200);
  assert.equal((await User.findById(user.id)).membershipActive, false);
});

test("a payment with no matching account is recorded but fulfils nothing", async () => {
  const res = await sendCheckout(api, {
    id: "cs_nobody",
    customer_details: { email: "nobody@example.com" },
    metadata: { kind: "membership" },
  });
  assert.equal(res.status, 200);
  const p = await Purchase.findOne({ sessionId: "cs_nobody" });
  assert.equal(p.fulfilled, false);
});

test("a payment can be matched by email when no user id was sent", async () => {
  const user = await registerUser("byemail@example.com");
  const res = await sendCheckout(api, {
    id: "cs_byemail",
    customer_details: { email: "ByEmail@Example.com" },
    metadata: { kind: "membership" },
  });
  assert.equal(res.status, 200);
  assert.equal((await User.findById(user.id)).membershipActive, true);
});

/* ===================== BUYING ADVENTURES ===================== */

test("buying a Game Mentor adventure makes the buyer a Game Mentor with a numbered GM code", async () => {
  const buyer = await registerUser("buyer1@example.com");
  await checkout(buyer, { kind: "membership" });
  assert.equal((await buyAdventure(buyer, "eq1")).status, 200);
  assert.equal((await buyAdventure(buyer, "eq1")).status, 200); // a repeat adds nothing

  assert.equal((await User.findById(buyer.id)).accountType, "gm");
  assert.equal(await AdventureAccess.countDocuments({ owner: buyer.id, adventure: eq1._id }), 1);

  const access = await accessOf(buyer, eq1);
  assert.match(access.accessCode, /^1-[A-Z2-9]{8}$/);
  assert.equal(access.sessionCode, undefined); // no Adventure Code until a session starts

  const [mine] = await mineOf(buyer);
  assert.equal(mine.role, "owner");
  assert.equal(mine.gmCode, access.accessCode);
  assert.equal(mine.adventureCode, null);
  assert.equal(mine.canPlay, true);
});

test("buying an adventure that does not require a Game Mentor leaves the buyer's role alone", async () => {
  const buyer = await registerUser("buyer3@example.com");
  await checkout(buyer, { kind: "membership" });
  assert.equal((await buyAdventure(buyer, "eq3")).status, 200);
  assert.equal((await User.findById(buyer.id)).accountType, "member");
  assert.ok(await accessOf(buyer, eq3));
});

test("an unknown adventure is recorded but nothing is granted", async () => {
  const buyer = await registerUser("buyer4@example.com");
  assert.equal((await buyAdventure(buyer, "nope")).status, 200);
  assert.equal(await AdventureAccess.countDocuments({ owner: buyer.id }), 0);
  assert.equal((await User.findById(buyer.id)).accountType, "registrant");
});

/* ===================== REDEEMING ===================== */

test("the GM code lets approved club members view, but not play", async () => {
  const { gm, member } = await makeClubWithMember("redeem");
  const access = await accessOf(gm, eq1);

  // An outsider is refused, with or without a membership.
  const outsider = await registerUser("outsider@example.com");
  await checkout(outsider, { kind: "membership" });
  assert.equal((await enter(outsider, access.accessCode)).status, 403);
  assert.equal((await api.get(`/api/adventures/${eq1._id}`, bearer(outsider.token))).status, 403);
  assert.equal(await levelOf(outsider), "none");

  // A club member gets in, case-insensitively, and entering twice adds nothing.
  let res = await enter(member, access.accessCode.toLowerCase());
  assert.equal(res.status, 200);
  assert.equal((await json(res)).grants, "view");
  assert.equal((await enter(member, access.accessCode)).status, 200);
  assert.equal((await AdventureAccess.findById(access._id)).players.length, 2);

  assert.equal((await api.get(`/api/adventures/${eq1._id}`, bearer(member.token))).status, 200);
  assert.equal(await levelOf(member), "view");

  // Players never see the codes.
  const [mine] = await mineOf(member);
  assert.equal(mine.role, "player");
  assert.equal(mine.canPlay, false);
  assert.equal(mine.gmCode, undefined);
  assert.equal(mine.adventureCode, undefined);
});

test("an Adventure Code lets members play until the Game Mentor ends the session", async () => {
  const { gm, member } = await makeClubWithMember("session");
  const { _id } = await accessOf(gm, eq1);

  assert.equal((await session(gm, _id, "start")).status, 200);
  const first = (await accessOf(gm, eq1)).sessionCode;
  assert.match(first, /^1-[A-Z2-9]{6}$/);

  const res = await enter(member, first.toLowerCase());
  assert.equal(res.status, 200);
  assert.equal((await json(res)).grants, "play");
  assert.equal(await levelOf(member), "play");

  assert.equal((await session(gm, _id, "end")).status, 200);
  assert.equal(await levelOf(member), "view");
  assert.equal((await enter(member, first)).status, 404);

  // Resuming: a different code, the same group, and the new code has to be entered.
  assert.equal((await session(gm, _id, "start")).status, 200);
  const resumed = await accessOf(gm, eq1);
  assert.notEqual(resumed.sessionCode, first);
  assert.equal(resumed.sessionNumber, 2);
  assert.equal(resumed.players.length, 2);
  assert.equal(await levelOf(member), "view");
  assert.equal((await enter(member, resumed.sessionCode)).status, 200);
  assert.equal(await levelOf(member), "play");

  // Only the owner may start or end sessions.
  assert.equal((await session(member, _id, "start")).status, 404);
  assert.equal((await session(member, _id, "end")).status, 404);
});

test("an expired Adventure Code stops working and is released", async () => {
  const { gm, member } = await makeClubWithMember("expiry");
  const other = await makeClubWithMember("expiryother");
  const { _id } = await accessOf(gm, eq1);
  await session(gm, _id, "start");
  const code = (await accessOf(gm, eq1)).sessionCode;
  await enter(member, code);

  await AdventureAccess.updateOne({ _id }, { sessionExpiresAt: new Date(Date.now() - 1000) });
  assert.equal(await levelOf(member), "view");
  assert.equal((await enter(member, code)).status, 404);
  assert.equal((await mineOf(gm))[0].adventureCode, null);

  // Another club starting a session frees the expired code for reuse.
  await session(other.gm, (await accessOf(other.gm, eq1))._id, "start");
  assert.equal((await AdventureAccess.findById(_id)).sessionCode, undefined);
});

test("several groups with no session running do not collide", async () => {
  const a = await registerUser("nosession1@example.com");
  const b = await registerUser("nosession2@example.com");
  await buyAdventure(a, "eq1");
  await buyAdventure(b, "eq1");
  for (const user of [a, b]) {
    const { _id } = await accessOf(user, eq1);
    await session(user, _id, "start");
    await session(user, _id, "end");
  }
  assert.equal((await accessOf(a, eq1)).sessionCode, undefined);
  assert.equal((await accessOf(b, eq1)).sessionCode, undefined);
});

test("a member who leaves the club can no longer play", async () => {
  const { gm, member } = await makeClubWithMember("leaver");
  const { _id } = await accessOf(gm, eq1);
  await session(gm, _id, "start");
  await enter(member, (await accessOf(gm, eq1)).sessionCode);
  await User.updateOne({ _id: member.id }, { clubApproved: false });
  assert.equal(await levelOf(member), "view");
});

test("codes carry the adventure's number", async () => {
  const buyer = await registerUser("numbered@example.com");
  await buyAdventure(buyer, "eq3");
  assert.match((await accessOf(buyer, eq3)).accessCode, /^3-/);
});

test("a member who has only asked to join the club is refused", async () => {
  const { gm, club } = await makeClubWithMember("pending");
  const pending = await registerUser("pendingp@example.com");
  await checkout(pending, { kind: "membership" });
  assert.equal(
    (await api.post("/api/club/join", { clubCode: club.clubCode }, bearer(pending.token))).status,
    200
  );
  const access = await accessOf(gm, eq1);
  assert.equal((await enter(pending, access.accessCode)).status, 403);
});

test("operator injection and unknown codes are rejected", async () => {
  const user = await registerUser("injector@example.com");
  for (const code of [{ $ne: null }, { $gt: "" }, { $regex: ".*" }]) {
    assert.equal((await enter(user, code)).status, 400);
  }
  assert.equal((await enter(user, "ZZZZZZ")).status, 404);
});

test("a locked adventure's code cannot be redeemed", async () => {
  const gm = await registerUser("lockedgm@example.com");
  await AdventureAccess.create({
    adventure: eq2._id,
    owner: gm.id,
    accessCode: "LOCKED",
    players: [gm.id],
  });
  assert.equal((await enter(gm, "LOCKED")).status, 400);
});

/* ===================== OWNER CONTROLS ===================== */

test("a new GM code replaces the old one but keeps the players", async () => {
  const { gm, member } = await makeClubWithMember("rotate");
  const before = await accessOf(gm, eq1);
  await enter(member, before.accessCode);

  const res = await api.post(`/api/adventures/mine/${before._id}/new-code`, {}, bearer(gm.token));
  assert.equal(res.status, 200);

  const after = await accessOf(gm, eq1);
  assert.notEqual(after.accessCode, before.accessCode);
  assert.match(after.accessCode, /^1-/);
  assert.equal(after.players.length, 2);

  // Only the owner may do it.
  const denied = await api.post(
    `/api/adventures/mine/${before._id}/new-code`,
    {},
    bearer(member.token)
  );
  assert.equal(denied.status, 404);
});

test("pausing stops new views and resuming allows them again", async () => {
  const { gm, member } = await makeClubWithMember("pause");
  const access = await accessOf(gm, eq1);
  const active = (isActive) =>
    api.post(`/api/adventures/mine/${access._id}/active`, { isActive }, bearer(gm.token));

  assert.equal((await active(false)).status, 200);
  assert.equal((await enter(member, access.accessCode)).status, 404);
  assert.equal((await active(true)).status, 200);
  assert.equal((await enter(member, access.accessCode)).status, 200);
  assert.equal((await active("yes")).status, 400);
});

/* ===================== $0 TEST PURCHASES ===================== */

test("a test purchase grants membership and adventures for $0 only while switched on", async () => {
  const user = await registerUser("zerobuyer@example.com");
  const buy = (body) => api.post("/api/payments/test-purchase", body, bearer(user.token));

  assert.equal((await json(await api.get("/api/payments/config"))).testPurchases, true);
  assert.equal((await buy({ kind: "membership" })).status, 200);
  assert.equal((await buy({ kind: "adventure", adventureSlug: "eq1" })).status, 200);
  assert.equal((await buy({ kind: "adventure", adventureSlug: "eq2" })).status, 404); // coming soon
  assert.equal((await User.findById(user.id)).accountType, "gm");
  assert.equal((await Purchase.findOne({ user: user.id, kind: "adventure" })).amount, 0);

  process.env.NODE_ENV = "production";
  assert.equal((await buy({ kind: "membership" })).status, 404);
  delete process.env.NODE_ENV;
  process.env.TEST_PURCHASES = "";
  assert.equal((await buy({ kind: "membership" })).status, 404);
  assert.equal((await json(await api.get("/api/payments/config"))).testPurchases, false);
  process.env.TEST_PURCHASES = "true";
});

/* ===================== CLUB SEARCH ===================== */

test("members can find a club by name and ask to join it, without seeing its code", async () => {
  const { gm, club } = await makeClubWithMember("searchable");
  const seeker = await registerUser("seeker@example.com");
  await checkout(seeker, { kind: "membership" });

  let res = await api.get("/api/club/search?q=searchable", bearer(seeker.token));
  assert.equal(res.status, 200);
  const found = await json(res);
  assert.equal(found.length, 1);
  assert.equal(found[0].clubCode, undefined);

  assert.equal((await api.get("/api/club/search?q=a", bearer(seeker.token))).status, 400);
  // Regex characters are matched literally, not interpreted.
  assert.equal((await api.get("/api/club/search?q=.*%5B(", bearer(seeker.token))).status, 200);

  res = await api.post("/api/club/join", { clubId: found[0].id }, bearer(seeker.token));
  assert.equal(res.status, 200);
  assert.equal(String(found[0].id), String(club._id));

  // The Game Mentor approves.
  assert.equal(
    (await api.post("/api/club/approve", { memberId: seeker.id }, bearer(gm.token))).status,
    200
  );
  // The member can then view the adventure with the GM code.
  assert.equal((await enter(seeker, (await accessOf(gm, eq1)).accessCode)).status, 200);
});

test("map: the Game Mentor sees every scenario, players only the ones switched on", async () => {
  const { gm, member } = await makeClubWithMember("map1");
  const [mine] = await mineOf(gm);
  const map = (me) => api.get(`/api/adventures/${eq1._id}/map`, bearer(me.token));
  const toggle = (code, visible) =>
    api.put(`/api/adventures/mine/${mine.id}/scenarios/${code}`, { visible }, bearer(gm.token));

  // A member who only has the GM code (view) cannot open the playing map.
  assert.equal((await enter(member, mine.gmCode)).status, 200);
  assert.equal((await map(member)).status, 403);

  const started = (await json(await session(gm, mine.id, "start")))[0];
  assert.equal((await enter(member, started.adventureCode)).status, 200);

  const gmView = await json(await map(gm));
  assert.equal(gmView.role, "gm");
  assert.ok(gmView.pins.length >= 3);
  assert.ok(gmView.pins.every((p) => p.revealed === false));

  // Nothing is on: the player gets no pins at all.
  const none = await json(await map(member));
  assert.equal(none.role, "player");
  assert.deepEqual(none.pins, []);

  // The player cannot switch anything on.
  assert.equal(
    (await api.put(`/api/adventures/mine/${mine.id}/scenarios/E1`, { visible: true }, bearer(member.token))).status,
    404
  );

  assert.equal((await toggle("E1", true)).status, 200);
  const one = await json(await map(member));
  assert.deepEqual(one.pins.map((p) => p.data.code), ["E1"]);
  assert.ok(!JSON.stringify(one).includes("EQ1-F-1"), "hidden scenarios are not sent");

  // Off again, and an unknown code is refused.
  assert.equal((await toggle("E1", false)).status, 200);
  assert.deepEqual((await json(await map(member))).pins, []);
  assert.equal((await toggle("ZZ", true)).status, 404);
  assert.equal((await toggle("E1", "yes")).status, 400);
});

test("map: switched-on scenarios are kept when the game is paused and resumed", async () => {
  const { gm, member } = await makeClubWithMember("map2");
  const [mine] = await mineOf(gm);
  const first = (await json(await session(gm, mine.id, "start")))[0];
  await enter(member, first.adventureCode);
  await api.put(`/api/adventures/mine/${mine.id}/scenarios/C5`, { visible: true }, bearer(gm.token));

  await session(gm, mine.id, "end");
  const second = (await json(await session(gm, mine.id, "start")))[0];
  assert.equal((await enter(member, second.adventureCode)).status, 200);

  const view = await json(await api.get(`/api/adventures/${eq1._id}/map`, bearer(member.token)));
  assert.deepEqual(view.pins.map((p) => p.data.code), ["C5"]);
});

test("every map pin has scene text, and no text exists for a pin that is not on the map", () => {
  const pins = require("../src/data/scenarioPins").eq1;
  const text = require("../src/data/scenarioText").eq1;
  const codes = pins.map((p) => p.data.code);

  assert.deepEqual(codes.filter((c) => !text[c] || !text[c].scene.trim()), []);
  assert.deepEqual(Object.keys(text).filter((c) => !codes.includes(c)), []);
  for (const c of codes) assert.ok(Array.isArray(text[c].clues), `${c} clues`);
});

test("scenario text: players get the scene only while it is on, and never the GM notes", async () => {
  const { gm, member } = await makeClubWithMember("text1");
  const [mine] = await mineOf(gm);
  const detail = (me, code) =>
    api.get(`/api/adventures/${eq1._id}/scenarios/${code}`, bearer(me.token));

  const started = (await json(await session(gm, mine.id, "start")))[0];
  await enter(member, started.adventureCode);

  // Switched off: the player cannot read it, the Game Mentor can.
  assert.equal((await detail(member, "A1")).status, 404);
  const asGm = await json(await detail(gm, "A1"));
  assert.match(asGm.scene, /Marshal/);
  assert.equal(asGm.people, "Pedro Velasquez, Ecoregional Marshal");
  assert.ok(asGm.clues.length >= 2);
  assert.match(asGm.gmNotes, /three days/);

  // Switched on: the player reads the scene and the clues, but the secrets stay out.
  await api.put(`/api/adventures/mine/${mine.id}/scenarios/A1`, { visible: true }, bearer(gm.token));
  const asPlayer = await json(await detail(member, "A1"));
  assert.equal(asPlayer.scene, asGm.scene);
  assert.deepEqual(asPlayer.clues, asGm.clues);
  assert.equal("gmNotes" in asPlayer, false);
  assert.ok(!JSON.stringify(asPlayer).includes("three days"));

  assert.equal((await detail(gm, "ZZ")).status, 404);
  assert.equal((await api.get(`/api/adventures/${eq1._id}/scenarios/A1`)).status, 401);
});

/* ===================== NOTIFICATIONS, PROFILES AND UNREAD CHAT ===================== */

const notesOf = async (me) => json(await api.get("/api/notifications", bearer(me.token)));

test("a join request tells the GM; approving or declining tells the player", async () => {
  const gm = await registerUser("gmnote@example.com");
  await checkout(gm, { kind: "membership" });
  await buyAdventure(gm, "eq1");
  const club = await json(await api.post("/api/club/create", { clubName: "Notes club" }, bearer(gm.token)));

  const a = await registerUser("anote@example.com");
  const b = await registerUser("bnote@example.com");
  for (const u of [a, b]) {
    await checkout(u, { kind: "membership" });
    assert.equal((await api.post("/api/club/join", { clubCode: club.clubCode }, bearer(u.token))).status, 200);
  }

  const forGm = await notesOf(gm);
  assert.equal(forGm.unreadNotifications, 2);
  assert.equal(forGm.items[0].type, "club_request");
  assert.match(forGm.items[0].title, /wants to join Notes club/);
  assert.match(forGm.items[0].body, /profile/);

  await api.post("/api/club/approve", { memberId: a.id }, bearer(gm.token));
  await api.post("/api/club/decline", { memberId: b.id }, bearer(gm.token));
  assert.equal((await notesOf(a)).items[0].type, "club_approved");
  assert.equal((await notesOf(b)).items[0].type, "club_declined");

  // Reading: someone else's notifications cannot be marked, only mine.
  const mine = await notesOf(gm);
  const other = await notesOf(a);
  let res = await api.post("/api/notifications/read", { ids: [other.items[0].id] }, bearer(gm.token));
  assert.equal((await json(res)).unreadNotifications, 2, "not touched");
  res = await api.post("/api/notifications/read", { ids: [mine.items[0].id] }, bearer(gm.token));
  assert.equal((await json(res)).unreadNotifications, 1);
  res = await api.post("/api/notifications/read", { all: true }, bearer(gm.token));
  assert.equal((await json(res)).unreadNotifications, 0);
  assert.equal((await api.post("/api/notifications/read", {}, bearer(gm.token))).status, 400);
  assert.equal((await api.get("/api/notifications")).status, 401);
});

test("the GM can open the profile of someone in their club, nobody else can", async () => {
  const gm = await registerUser("gmprof@example.com");
  await checkout(gm, { kind: "membership" });
  await buyAdventure(gm, "eq1");
  const club = await json(await api.post("/api/club/create", { clubName: "Profile club" }, bearer(gm.token)));

  const applicant = await registerUser("applicant@example.com");
  await checkout(applicant, { kind: "membership" });
  await api.post("/api/club/join", { clubCode: club.clubCode }, bearer(applicant.token));
  await User.updateOne(
    { _id: applicant.id },
    { "profile.aboutMe": "I plant trees", "profile.location": "Albany", "stats.quests": 4, xp: 120 }
  );

  const outsider = await registerUser("viewoutsider@example.com");

  const open = (viewer, id) => api.get(`/api/club/people/${id}`, bearer(viewer.token));

  const res = await open(gm, applicant.id);
  assert.equal(res.status, 200);
  const view = await json(res);
  assert.equal(view.clubRole, "pending");
  assert.equal(view.about.aboutMe, "I plant trees");
  assert.equal(view.about.location, "Albany");
  assert.equal(view.stats.quests, 4);
  assert.equal(view.stats.xp, 120);
  const text = JSON.stringify(view);
  assert.ok(!text.includes("applicant@example.com") && !/password/i.test(text), "no email or password");

  assert.equal((await open(applicant, gm.id)).status, 403, "applicants are not staff");
  assert.equal((await open(outsider, applicant.id)).status, 403);
  assert.equal((await open(gm, outsider.id)).status, 404, "not in this club");
  assert.equal((await open(gm, "nope")).status, 400);
});

test("switching a scenario on or off, and ending the session, notifies the players", async () => {
  const { gm, member } = await makeClubWithMember("note3");
  const [mine] = await mineOf(gm);
  const started = (await json(await session(gm, mine.id, "start")))[0];
  await enter(member, started.adventureCode);
  const toggle = (visible) =>
    api.put(`/api/adventures/mine/${mine.id}/scenarios/E1`, { visible }, bearer(gm.token));
  const before = (await notesOf(member)).items.length;

  await toggle(true);
  await toggle(true); // no change: no second notification
  let items = (await notesOf(member)).items;
  assert.equal(items.length, before + 1);
  assert.equal(items[0].type, "scenario_on");
  assert.equal(items[0].title, "Scenario E1 is now enabled");
  assert.equal(items[0].data.code, "E1");

  await toggle(false);
  items = (await notesOf(member)).items;
  assert.equal(items[0].type, "scenario_off");

  await session(gm, mine.id, "end");
  assert.equal((await notesOf(member)).items[0].type, "session_ended");
  // The GM is not notified about their own actions.
  assert.ok(!(await notesOf(gm)).items.some((n) => n.type.startsWith("scenario")));
});

test("chat keeps unread counts and shows when the other person has read", async () => {
  const { gm, member } = await makeClubWithMember("unread");
  const conv = await json(await api.post("/api/chat/conversations", { userId: gm.id }, bearer(member.token)));
  const say = (me, text) =>
    api.post(`/api/chat/conversations/${conv.id}/messages`, { text }, bearer(me.token));

  await say(member, "hello");
  await say(member, "are you there?");

  let inbox = await json(await api.get("/api/chat/conversations", bearer(gm.token)));
  assert.equal(inbox[0].unread, 2);
  assert.equal((await notesOf(gm)).unreadMessages, 2);
  assert.equal((await json(await api.get("/api/chat/conversations", bearer(member.token))))[0].unread, 0);
  assert.equal((await json(await api.get("/api/chat/conversations", bearer(member.token))))[0].otherReadAt, null);

  // The GM opens it: nothing unread, and the member can see it was read.
  assert.equal((await api.post(`/api/chat/conversations/${conv.id}/read`, {}, bearer(gm.token))).status, 200);
  inbox = await json(await api.get("/api/chat/conversations", bearer(gm.token)));
  assert.equal(inbox[0].unread, 0);
  assert.equal((await notesOf(gm)).unreadMessages, 0);
  const seen = (await json(await api.get("/api/chat/conversations", bearer(member.token))))[0].otherReadAt;
  assert.ok(seen, "the member can see when it was read");

  // A new message is unread again; a stranger cannot mark someone else's chat.
  await say(member, "one more");
  assert.equal((await json(await api.get("/api/chat/conversations", bearer(gm.token))))[0].unread, 1);
  const stranger = await registerUser("strangerunread@example.com");
  assert.equal((await api.post(`/api/chat/conversations/${conv.id}/read`, {}, bearer(stranger.token))).status, 404);
});
