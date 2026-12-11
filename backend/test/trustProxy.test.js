// TRUST_PROXY: behind a proxy such as ngrok, each visitor gets their own rate limit.
process.env.TRUST_PROXY = "1";
process.env.AUTH_RATE_LIMIT_MAX = "3";

const test = require("node:test");
const assert = require("node:assert/strict");
const { start } = require("./helpers");

let api;
test.before(async () => {
  api = await start();
});
test.after(async () => {
  await api.close();
});

const login = (ip) => api.post("/api/auth/login", {}, { "x-forwarded-for": ip });

test("with TRUST_PROXY each visitor behind the proxy has their own limit", async () => {
  let last;
  for (let i = 0; i < 6; i++) last = await login("203.0.113.10");
  assert.equal(last.status, 429, "the first visitor is limited");

  // Someone else behind the same proxy is not affected by that.
  assert.notEqual((await login("203.0.113.99")).status, 429);
});
