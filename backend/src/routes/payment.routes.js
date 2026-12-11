const crypto = require("crypto");
const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();

const { verifyStripeSignature } = require("../utils/stripeSignature");
const purchases = require("../services/purchase.service");
const checkoutService = require("../services/checkout.service");
const authMiddleware = require("../middleware/auth.middleware");
const Adventure = require("../models/Adventure");

// This router sits ahead of the app-wide limiter (the webhook must not be throttled), so
// the routes users call get their own.
const buyLimiter = rateLimit({
  standardHeaders: true,
  legacyHeaders: false,
  windowMs: 15 * 60 * 1000,
  limit: 30,
  message: { message: "Too many attempts, please try again later" },
});

// $0 purchases for testing. Off unless TEST_PURCHASES=true, and never in production.
const testPurchasesOn = () =>
  process.env.TEST_PURCHASES === "true" && process.env.NODE_ENV !== "production";

router.get("/config", buyLimiter, (_req, res) => res.json({ testPurchases: testPurchasesOn() }));

router.post("/test-purchase", buyLimiter, authMiddleware, express.json({ limit: "2kb" }), async (req, res) => {
  if (!testPurchasesOn()) return res.status(404).json({ message: "Not found" });

  try {
    const { kind, adventureSlug } = req.body || {};
    if (kind !== "membership" && kind !== "adventure") {
      return res.status(400).json({ message: "Unknown purchase type" });
    }

    const metadata = { kind };
    if (kind === "adventure") {
      const slug = String(adventureSlug || "").trim().toLowerCase();
      const adventure = slug && (await Adventure.findOne({ slug }));
      if (!adventure || !adventure.isPublished || !adventure.unlocked) {
        return res.status(404).json({ message: "Adventure not found" });
      }
      metadata.adventureSlug = adventure.slug;
    }

    // Fulfilled exactly like a paid Stripe session, with an amount of zero.
    await purchases.handleCheckoutCompleted({
      id: `test_${crypto.randomUUID()}`,
      payment_status: "paid",
      amount_total: 0,
      currency: "usd",
      client_reference_id: req.user.userId,
      metadata,
    });
    res.json({ message: "Test purchase complete" });
  } catch (err) {
    console.error("Test purchase failed:", err.message);
    res.status(500).json({ message: "Test purchase failed" });
  }
});

// Signed-in users start a checkout here; the returned Stripe URL is opened in a browser.
// Mounted before the app-wide JSON parser, so it parses its own (small) body.
router.post("/checkout", buyLimiter, authMiddleware, express.json({ limit: "2kb" }), async (req, res) => {
  try {
    const { kind, adventureSlug } = req.body || {};
    res.json(await checkoutService.createCheckoutSession(req.user.userId, { kind, adventureSlug }));
  } catch (err) {
    if (err.status) return res.status(err.status).json({ message: err.message });
    console.error("Checkout failed:", err.message);
    res.status(500).json({ message: "Could not start checkout" });
  }
});

// Stripe signs the exact bytes it sends, so this route reads the raw body. It is mounted
// before express.json() in app.js.
router.post("/stripe/webhook", express.raw({ type: "application/json", limit: "1mb" }), async (req, res) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return res.status(503).json({ message: "Payments are not configured" });

  if (!verifyStripeSignature(req.body, req.get("stripe-signature"), secret)) {
    return res.status(400).json({ message: "Invalid signature" });
  }

  try {
    const event = JSON.parse(req.body.toString("utf8"));

    if (event.type === "checkout.session.completed") {
      await purchases.handleCheckoutCompleted(event.data && event.data.object);
    }

    // Anything else is acknowledged so Stripe stops retrying it.
    res.json({ received: true });
  } catch (err) {
    console.error("Stripe webhook failed:", err.message);
    // 500 makes Stripe retry; fulfilment is idempotent so a retry is safe.
    res.status(500).json({ message: "Webhook handling failed" });
  }
});

module.exports = router;
