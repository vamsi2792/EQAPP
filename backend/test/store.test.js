// The public website: its pages and the storefront's product list, against an in-memory MongoDB.
process.env.STRIPE_MEMBERSHIP_PRICE_ID = "price_member";

const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const { start } = require("./helpers");
const Adventure = require("../src/models/Adventure");

let mongod;
let api;

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Adventure.init();
  api = await start();

  await Adventure.create({ slug: "eq1", title: "Hudson", unlocked: true, stripePriceId: "price_eq1", order: 1 });
  await Adventure.create({ slug: "nopriced", title: "No price", unlocked: true, order: 2 });
  await Adventure.create({ slug: "soon", title: "Soon", unlocked: false, stripePriceId: "price_soon", order: 3 });
  await Adventure.create({ slug: "hidden", title: "Hidden", unlocked: true, stripePriceId: "price_h", isPublished: false, order: 4 });
});

test.after(async () => {
  await api.close();
  await mongoose.disconnect();
  await mongod.stop();
});

test("the website pages are served, with and without .html", async () => {
  for (const [path, text] of [
    ["/", "What is EarthQuest?"],
    ["/storefront", "Storefront"],
    ["/credits", "Vamsi Muppana"],
    ["/thank-you", "Thank you"],
    ["/storefront.html", "Storefront"],
  ]) {
    const res = await api.get(path);
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get("content-type"), /text\/html/, path);
    assert.ok((await res.text()).includes(text), `${path} mentions "${text}"`);
  }
  assert.equal((await api.get("/store.js")).status, 200);
  assert.equal((await api.get("/site.css")).status, 200);
  assert.equal((await api.get("/nothing-here")).status, 404);
});

test("the old /membership link goes to the storefront", async () => {
  const res = await fetch(`${api.base}/membership`, { redirect: "manual" });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), "/storefront");
});

test("the product list is public and only offers what can really be bought", async () => {
  const res = await api.get("/api/store/products");
  assert.equal(res.status, 200);
  const data = await res.json();

  assert.equal(data.membership.forSale, true);
  assert.deepEqual(
    data.adventures.map((a) => [a.slug, a.forSale]),
    [["eq1", true], ["nopriced", false], ["soon", false]]
  );
  assert.ok(!JSON.stringify(data).includes("hidden"), "unpublished adventures are not listed");
  assert.ok(!JSON.stringify(data).includes("price_"), "Stripe price ids are never sent");
  assert.ok(data.comingSoon.length >= 4);
});

test("membership is not offered when no Stripe price is set", async () => {
  const saved = process.env.STRIPE_MEMBERSHIP_PRICE_ID;
  delete process.env.STRIPE_MEMBERSHIP_PRICE_ID;
  try {
    const data = await (await api.get("/api/store/products")).json();
    assert.equal(data.membership.forSale, false);
  } finally {
    process.env.STRIPE_MEMBERSHIP_PRICE_ID = saved;
  }
});
