// Vanguardian profiles, pictures and sharing with the club, against an in-memory MongoDB.
const os = require("os");
const fs = require("fs");
const path = require("path");

process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "eq-uploads-"));
process.env.AUTH_RATE_LIMIT_MAX = "1000";

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const { lastOtpFor } = require("./mockEmail");
const { start } = require("./helpers");

const User = require("../src/models/User");
const Club = require("../src/models/Club");
const Vanguardian = require("../src/models/Vanguardian");

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

let mongod;
let api;

const ADMIN = { "x-admin-key": "test-admin-key" };
const bearer = (me) => ({ authorization: `Bearer ${me.token}` });
const json = (res) => res.json();

const registerUser = async (email, password = "password123") => {
  const username = email.split("@")[0];
  await api.post("/api/auth/signup", { firstName: "Test", lastName: username, username, email, password });
  await api.post("/api/auth/verify-email", { email, otp: lastOtpFor(email) });
  const body = await json(await api.post("/api/auth/login", { email, password }));
  return { id: body.user.id, token: body.token };
};

const registerGm = async (email) => {
  const u = await registerUser(email);
  await api.post("/api/auth/upgrade-member", { userId: u.id }, ADMIN);
  await api.post("/api/auth/upgrade-gm", { userId: u.id }, ADMIN);
  return u;
};

// A club with a GM and approved members.
const makeClub = async (gm, members = []) => {
  const club = await json(await api.post("/api/club/create", { clubName: `Club ${gm.id.slice(-5)}` }, bearer(gm)));
  for (const m of members) {
    await api.post("/api/club/join", { clubCode: club.clubCode }, bearer(m));
    await api.post("/api/club/approve", { memberId: m.id }, bearer(gm));
  }
  return club;
};

const create = (me, name) => api.post("/api/vanguardians", { name }, bearer(me));
const get = (me, id) => api.get(`/api/vanguardians/${id}`, bearer(me));
const put = (me, id, body) => api.put(`/api/vanguardians/${id}`, body, bearer(me));
const sharedBy = (me, userId) => api.get(`/api/vanguardians/of/${userId}`, bearer(me));
const del = (me, id) => fetch(`${api.base}/api/vanguardians/${id}`, { method: "DELETE", headers: bearer(me) });
const uploadTo = (path, me, buf, name = "pic.png", type = "image/png") => {
  const form = new FormData();
  form.append("image", new Blob([buf], { type }), name);
  return fetch(`${api.base}${path}`, { method: "POST", headers: bearer(me), body: form });
};

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await User.init();
  await Club.init();
  await Vanguardian.init();
  api = await start();
});

test.after(async () => {
  await api.close();
  await mongoose.disconnect();
  await mongod.stop();
});

test("a player creates, fills in, lists and deletes Vanguardians", async () => {
  const me = await registerUser("van1@example.com");

  // Needs a name.
  assert.equal((await create(me, "")).status, 400);
  assert.equal((await create(me, "x".repeat(81))).status, 400);
  assert.equal((await api.post("/api/vanguardians", {}, bearer(me))).status, 400);

  const res = await create(me, '  Ollamh "GreyWolf" Grayhe  ');
  assert.equal(res.status, 201);
  const v = await json(res);
  assert.equal(v.name, 'Ollamh "GreyWolf" Grayhe');
  assert.equal(v.sharedWithClub, false);
  assert.equal(v.stats.knowledge, null);

  const saved = await json(
    await put(me, v.id, {
      homeEcoregion: "Hudson Valley",
      academy: "Hudson Academy",
      otherInformation: "Carries a map.",
      stats: { knowledge: 7, resources: "12", wellness: null },
    })
  );
  assert.equal(saved.homeEcoregion, "Hudson Valley");
  assert.equal(saved.stats.knowledge, 7);
  assert.equal(saved.stats.resources, 12);
  assert.equal(saved.stats.wellness, null);
  assert.equal(saved.name, v.name, "untouched fields stay");

  assert.deepEqual((await json(await api.get("/api/vanguardians", bearer(me)))).map((x) => x.id), [v.id]);

  assert.equal((await del(me, v.id)).status, 200);
  assert.deepEqual(await json(await api.get("/api/vanguardians", bearer(me))), []);
  assert.equal((await get(me, v.id)).status, 404);
});

test("bad input is refused and nothing is half-saved", async () => {
  const me = await registerUser("van2@example.com");
  const v = await json(await create(me, "Checks"));

  for (const body of [
    { name: "" },
    { name: 5 },
    { academy: "a".repeat(201) },
    { staffDescription: "a".repeat(2001) },
    { stats: { knowledge: 100 } },
    { stats: { knowledge: -1 } },
    { stats: { knowledge: 1.5 } },
    { stats: { knowledge: "abc" } },
    { stats: [] },
    { sharedWithClub: "yes" },
    { homeEcoregion: { $ne: 1 } },
  ]) {
    assert.equal((await put(me, v.id, body)).status, 400, JSON.stringify(body));
  }

  // The valid field in a mixed request is not saved when another field is bad.
  assert.equal((await put(me, v.id, { academy: "Kept?", stats: { knowledge: 100 } })).status, 400);
  assert.equal((await json(await get(me, v.id))).academy, "");

  assert.equal((await get(me, "not-an-id")).status, 404);
  assert.equal((await api.get("/api/vanguardians")).status, 401);
});

test("a player can have at most five Vanguardians", async () => {
  const me = await registerUser("van3@example.com");
  for (let i = 1; i <= 5; i++) assert.equal((await create(me, `Hero ${i}`)).status, 201);
  const res = await create(me, "Hero 6");
  assert.equal(res.status, 400);
  assert.match((await json(res)).message, /at most 5/);
});

test("nobody can read or change someone else's Vanguardian, and an outsider sees none shared", async () => {
  const gm = await registerGm("vgm1@example.com");
  const owner = await registerUser("vowner1@example.com");
  const mate = await registerUser("vmate1@example.com");
  const outsider = await registerUser("voutsider1@example.com");
  await makeClub(gm, [owner, mate]);

  const v = await json(await create(owner, "Private one"));

  // Not shared yet: a club mate gets "not found", and so does everyone else.
  assert.equal((await get(mate, v.id)).status, 404);
  assert.equal((await get(outsider, v.id)).status, 404);
  assert.equal((await put(mate, v.id, { academy: "Hacked" })).status, 404);
  assert.equal((await del(mate, v.id)).status, 404);
  assert.equal((await uploadTo(`/api/vanguardians/${v.id}/avatar`, mate, PNG)).status, 404);

  // Shared: the club mate may read it, but still not change it. The outsider still cannot.
  assert.equal((await put(owner, v.id, { sharedWithClub: true })).status, 200);
  const seen = await json(await get(mate, v.id));
  assert.equal(seen.name, "Private one");
  assert.equal("sharedWithClub" in seen, false, "the sharing switch is the owner's business");
  assert.equal((await put(mate, v.id, { academy: "Hacked" })).status, 404);
  assert.equal((await get(outsider, v.id)).status, 404);

  // Switched off again: gone for the club mate.
  await put(owner, v.id, { sharedWithClub: false });
  assert.equal((await get(mate, v.id)).status, 404);
});

test("what a club mate shares: Player Profile and Vanguardians, each on its own switch", async () => {
  const gm = await registerGm("vgm2@example.com");
  const owner = await registerUser("vowner2@example.com");
  const mate = await registerUser("vmate2@example.com");
  const outsider = await registerUser("voutsider2@example.com");
  await makeClub(gm, [owner, mate]);

  const filled = await api.put(
    "/api/profile/update",
    { profile: { aboutMe: "Hello", age: "30", gender: "x", location: "India" } },
    bearer(owner)
  );
  assert.equal(filled.status, 200);
  const shared = await json(await create(owner, "Shared hero"));
  await create(owner, "Secret hero");
  await put(owner, shared.id, { sharedWithClub: true });

  // The Player Profile is private until switched on.
  let view = await json(await sharedBy(mate, owner.id));
  assert.equal(view.player, null);
  assert.deepEqual(view.vanguardians.map((v) => v.name), ["Shared hero"]);

  let res = await api.put("/api/profile/sharing", { sharedWithClub: true }, bearer(owner));
  assert.equal(res.status, 200);
  assert.equal((await json(res)).sharedWithClub, true);

  view = await json(await sharedBy(mate, owner.id));
  assert.equal(view.player.aboutMe, "Hello");
  assert.equal(view.player.location, "India");
  const text = JSON.stringify(view);
  assert.ok(!text.includes("owner2@example.com") && !text.includes('"age"') && !text.includes('"gender"'),
    "email, age and gender are never shared");
  assert.ok(!text.includes("Secret hero"));

  // GMs share the same way as everyone; an outsider gets nothing at all.
  assert.equal((await sharedBy(gm, owner.id)).status, 200);
  assert.equal((await sharedBy(outsider, owner.id)).status, 404);
  assert.equal((await sharedBy(mate, "bad")).status, 404);
  assert.equal((await api.put("/api/profile/sharing", { sharedWithClub: "yes" }, bearer(owner))).status, 400);

  // Leaving the club ends access straight away.
  await api.post("/api/club/leave", {}, bearer(mate));
  assert.equal((await sharedBy(mate, owner.id)).status, 404);
});

test("pending club applicants cannot see what members share", async () => {
  const gm = await registerGm("vgm3@example.com");
  const owner = await registerUser("vowner3@example.com");
  const applicant = await registerUser("vapplicant3@example.com");
  const club = await makeClub(gm, [owner]);

  await api.post("/api/club/join", { clubCode: club.clubCode }, bearer(applicant)); // not approved
  const v = await json(await create(owner, "Open hero"));
  await put(owner, v.id, { sharedWithClub: true });

  assert.equal((await get(applicant, v.id)).status, 404);
  assert.equal((await sharedBy(applicant, owner.id)).status, 404);
});

test("pictures: a Vanguardian's and the player's own, replaced and cleaned up", async () => {
  const me = await registerUser("van4@example.com");
  const v = await json(await create(me, "Pictured"));
  const avatarDir = path.join(process.env.UPLOAD_DIR, "avatars");

  // Vanguardian picture.
  let res = await uploadTo(`/api/vanguardians/${v.id}/avatar`, me, PNG);
  assert.equal(res.status, 200);
  const first = (await json(res)).avatar;
  assert.match(first, /^\/uploads\/avatars\/[a-f0-9]{32}\.png$/);
  assert.equal((await fetch(api.base + first)).status, 200, "the picture is served");

  // A new one replaces it, and the old file is removed.
  res = await uploadTo(`/api/vanguardians/${v.id}/avatar`, me, PNG);
  const second = (await json(res)).avatar;
  assert.notEqual(second, first);
  assert.equal(fs.existsSync(path.join(avatarDir, path.basename(first))), false);

  // Not an image, or no file.
  assert.equal((await uploadTo(`/api/vanguardians/${v.id}/avatar`, me, Buffer.from("<script>x</script>"), "x.png")).status, 400);
  assert.equal((await fetch(`${api.base}/api/vanguardians/${v.id}/avatar`, { method: "POST", headers: bearer(me), body: new FormData() })).status, 400);

  // Deleting the Vanguardian removes its picture.
  await del(me, v.id);
  assert.equal(fs.existsSync(path.join(avatarDir, path.basename(second))), false);

  // The player's own picture: the stock icon is replaced and never deleted from disk.
  res = await uploadTo("/api/profile/avatar", me, PNG);
  assert.equal(res.status, 200);
  const mine = (await json(res)).avatar;
  assert.match(mine, /^\/uploads\/avatars\//);
  const profile = await json(await api.get("/api/profile", bearer(me)));
  assert.equal(profile.avatar, mine);
  assert.equal(profile.sharedWithClub, false);
  assert.equal((await uploadTo("/api/profile/avatar", me, Buffer.from("nope"), "a.png")).status, 400);
  assert.equal((await fetch(`${api.base}/api/profile/avatar`, { method: "POST", body: new FormData() })).status, 401);
});
