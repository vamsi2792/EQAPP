const User = require("../models/User");
const Adventure = require("../models/Adventure");
const AdventureAccess = require("../models/AdventureAccess");

const STRIPE_SESSIONS_URL = "https://api.stripe.com/v1/checkout/sessions";

const fail = (status, message) => Object.assign(new Error(message), { status });

const storeUrl = () => (process.env.STORE_URL || "https://earthquest.com").replace(/\/+$/, "");

/**
 * Creates a Stripe Checkout Session for the signed-in user and returns its URL.
 * `client_reference_id` and `metadata` are exactly what the webhook in purchase.service.js
 * reads, so the payment is fulfilled on the right account.
 *
 * kind "membership": priced by STRIPE_MEMBERSHIP_PRICE_ID.
 * kind "adventure":  priced by the adventure's own `stripePriceId`.
 */
const createCheckoutSession = async (userId, { kind, adventureSlug }) => {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) throw fail(503, "Payments are not configured");

  if (kind !== "membership" && kind !== "adventure") throw fail(400, "Unknown purchase type");

  const user = await User.findById(userId);
  if (!user) throw fail(404, "User not found");

  let priceId;
  const metadata = { kind };

  if (kind === "membership") {
    priceId = process.env.STRIPE_MEMBERSHIP_PRICE_ID;
    if (!priceId) throw fail(503, "Membership is not available yet");
  } else {
    const slug = String(adventureSlug || "").trim().toLowerCase();
    const adventure = slug && (await Adventure.findOne({ slug }));
    // Same answer for "missing", "unpublished" and "coming soon" so nothing is revealed.
    if (!adventure || !adventure.isPublished || !adventure.unlocked) {
      throw fail(404, "Adventure not found");
    }
    if (!adventure.stripePriceId) throw fail(503, "This adventure is not for sale yet");
    if (await AdventureAccess.exists({ adventure: adventure._id, owner: user._id })) {
      throw fail(409, "You already own this adventure");
    }
    priceId = adventure.stripePriceId;
    metadata.adventureSlug = adventure.slug;
  }

  const form = new URLSearchParams({
    mode: "payment",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": "1",
    client_reference_id: String(user._id),
    customer_email: user.email,
    success_url: `${storeUrl()}/thank-you?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${storeUrl()}/`,
  });
  for (const [key, value] of Object.entries(metadata)) form.set(`metadata[${key}]`, value);

  const response = await fetch(STRIPE_SESSIONS_URL, {
    method: "POST",
    headers: {
      authorization: `Bearer ${secretKey}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: form,
  });
  const body = await response.json().catch(() => ({}));

  if (!response.ok || !body.url) {
    // Stripe's message can name prices or keys, so log it and send a generic one.
    console.error("Stripe checkout failed:", response.status, body.error && body.error.message);
    throw fail(502, "Could not start checkout. Please try again.");
  }

  return { url: body.url };
};

module.exports = { createCheckoutSession };
