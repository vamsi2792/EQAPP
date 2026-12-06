// Starting a Stripe Checkout Session from the backend, against an in-memory MongoDB.
// Stripe's API is stubbed; every other request goes through to the real test server.
process.env.AUTH_RATE_LIMIT_MAX = "1000";
process.env.STRIPE_SECRET_KEY = "sk_test_fake";
process.env.STRIPE_MEMBERSHIP_PRICE_ID = "price_member";
process.env.STORE_URL = "https://shop.example.com/";

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const { lastOtpFor } = require("./mockEmail");
const { start } = require("./helpers");

const User = require("../src/models/User");
const Adventure = require("../src/models/Adventure");
const AdventureAccess = require("../src/models/AdventureAccess");

let mongod;
let api;
let sent; // the last request our code sent to Stripe
let stripeReply = { status: 200, body: { id: "cs_test_1", url: "https://checkout.stripe.com/pay/cs_test_1" } };

const realFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => {
  if (String(url).startsWith("https://api.stripe.com/")) {
    sent = { url: String(url), headers: opts.headers, form: new URLSearchParams(String(opts.body)) };
    return Promise.resolve(new Response(JSON.stringify(stripeReply.body), { status: stripeReply.status }));
  }
  return realFetch(url, opts);
};

const bearer = (token) => ({ authorization: `Bearer ${token}` });

const registerUser = async (email, password = "password123") => {
  const username = email.split("@")[0];
  await api.post("/api/auth/signup", { firstName: "Test", lastName: username, username, email, password });
  await api.post("/api/auth/verify-email", { email, otp: lastOtpFor(email) });
  const body = await (await api.post("/api/auth/login", { email, password })).json();
  return { id: body.user.id, email, token: body.token };
};

const startCheckout = (user, body) => api.post("/api/payments/checkout", body, bearer(user.token));

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await User.init();
  await Adventure.init();
  await AdventureAccess.init();
  api = await start();

  await Adventure.create({ slug: "eq1", title: "One", unlocked: true, stripePriceId: "price_eq1", order: 1 });
  await Adventure.create({ slug: "nopriced", title: "No price", unlocked: true, order: 2 });
  await Adventure.create({ slug: "soon", title: "Soon", unlocked: false, stripePriceId: "price_soon", order: 3 });
});

test.after(async () => {
  globalThis.fetch = realFetch;
  await api.close();
  await mongoose.disconnect();
  await mongod.stop();
});

test("checkout needs a signed-in user", async () => {
  const res = await api.post("/api/payments/checkout", { kind: "membership" });
  assert.equal(res.status, 401);
});

test("membership checkout sends the fields the webhook reads", async () => {
  const user = await registerUser("buyer1@example.com");
  const res = await startCheckout(user, { kind: "membership" });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).url, "https://checkout.stripe.com/pay/cs_test_1");

  assert.equal(sent.url, "https://api.stripe.com/v1/checkout/sessions");
  assert.equal(sent.headers.authorization, "Bearer sk_test_fake");
  assert.equal(sent.form.get("mode"), "payment");
  assert.equal(sent.form.get("line_items[0][price]"), "price_member");
  assert.equal(sent.form.get("client_reference_id"), user.id);
  assert.equal(sent.form.get("customer_email"), user.email);
  assert.equal(sent.form.get("metadata[kind]"), "membership");
  assert.equal(sent.form.get("metadata[adventureSlug]"), null);
  assert.equal(sent.form.get("cancel_url"), "https://shop.example.com/");
});

test("adventure checkout uses that adventure's price and slug", async () => {
  const user = await registerUser("buyer2@example.com");
  const res = await startCheckout(user, { kind: "adventure", adventureSlug: "EQ1" });
  assert.equal(res.status, 200);
  assert.equal(sent.form.get("line_items[0][price]"), "price_eq1");
  assert.equal(sent.form.get("metadata[kind]"), "adventure");
  assert.equal(sent.form.get("metadata[adventureSlug]"), "eq1");
});

test("adventures that are missing, coming soon or without a price cannot be bought", async () => {
  const user = await registerUser("buyer3@example.com");
  for (const [slug, status] of [["nope", 404], ["soon", 404], ["nopriced", 503]]) {
    const res = await startCheckout(user, { kind: "adventure", adventureSlug: slug });
    assert.equal(res.status, status, slug);
  }
});

test("someone who already owns the adventure is refused", async () => {
  const user = await registerUser("buyer4@example.com");
  const eq1 = await Adventure.findOne({ slug: "eq1" });
  await AdventureAccess.create({
    adventure: eq1._id,
    owner: user.id,
    accessCode: "AAAAAA",
    gmCode: "BBBBBBBB",
    players: [user.id],
  });
  const res = await startCheckout(user, { kind: "adventure", adventureSlug: "eq1" });
  assert.equal(res.status, 409);
});

test("unknown purchase types are rejected", async () => {
  const user = await registerUser("buyer5@example.com");
  assert.equal((await startCheckout(user, { kind: "gift" })).status, 400);
  assert.equal((await startCheckout(user, {})).status, 400);
});

test("a Stripe failure gives a generic error without Stripe's message", async () => {
  const user = await registerUser("buyer6@example.com");
  stripeReply = { status: 400, body: { error: { message: "No such price: 'price_member'" } } };
  const res = await startCheckout(user, { kind: "membership" });
  stripeReply = { status: 200, body: { id: "cs_test_1", url: "https://checkout.stripe.com/pay/cs_test_1" } };
  assert.equal(res.status, 502);
  assert.ok(!JSON.stringify(await res.json()).includes("price_member"));
});
