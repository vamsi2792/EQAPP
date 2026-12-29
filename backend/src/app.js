const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");
const mongoose = require("mongoose");

const authRoutes = require("./routes/auth.routes");
const adventureRoutes = require("./routes/adventure.routes");
const clubRoutes = require("./routes/club.routes");
const profileRoutes = require("./routes/profile.routes");
const arcgisRoutes = require("./routes/arcgis.routes");
const scenarioRoutes = require("./routes/scenario.routes");
const notificationRoutes = require("./routes/notification.routes");
const chatRoutes = require("./routes/chat.routes");
const paymentRoutes = require("./routes/payment.routes");
const storeRoutes = require("./routes/store.routes");
const vanguardianRoutes = require("./routes/vanguardian.routes");
const { allowedOrigins } = require("./config/cors");
const { UPLOAD_ROOT } = require("./utils/imageUpload");
// const productRoutes = require("./routes/product.routes");


// Treat any "$operator" inside user-supplied query values as a literal, so a body like
// { "code": { "$ne": null } } can never be used as a query operator (NoSQL injection).
mongoose.set("sanitizeFilter", true);

const app = express();

// Behind a proxy or tunnel (ngrok, a load balancer) every request arrives from the proxy's
// address, so the rate limits would treat all users as one. TRUST_PROXY is how many proxies sit
// in front of the server (1 for ngrok). Leave it unset when clients connect directly: trusting
// the header there would let anyone fake their address and dodge the limits.
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY));

// CSP is off because the bundled ArcGIS map page relies on inline/third-party scripts.
app.use(helmet({ contentSecurityPolicy: false }));

app.use(cors(allowedOrigins.length ? { origin: allowedOrigins } : undefined));

// Stripe webhook needs the raw body, so it is mounted before the JSON parser.
app.use("/api/payments", paymentRoutes);

app.use(express.json({ limit: "100kb" }));

// The public website (home, storefront, credits). Pages are found without ".html", and the
// files are served before the rate limit so ordinary page views never use up its budget.
app.use(express.static(path.join(__dirname, "website"), { extensions: ["html"] }));
app.get("/membership", (req, res) => res.redirect("/storefront"));

// Broad ceiling for every route, plus a much tighter one for credential/OTP endpoints.
const limiterOpts = { standardHeaders: true, legacyHeaders: false };
app.use(rateLimit({ ...limiterOpts, windowMs: 15 * 60 * 1000, limit: Number(process.env.GLOBAL_RATE_LIMIT_MAX) || 300 }));
// Join/redeem endpoints take short guessable codes, so they get a tight limit as well.
const codeLimiter = rateLimit({
  ...limiterOpts,
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.CODE_RATE_LIMIT_MAX) || 30,
  message: { message: "Too many attempts, please try again later" },
});
// Chat polls history and sends messages, so it gets more headroom than the code endpoints.
const chatLimiter = rateLimit({
  ...limiterOpts,
  windowMs: 60 * 1000,
  limit: 120,
  message: { message: "Too many requests, slow down" },
});
const authLimiter = rateLimit({
  ...limiterOpts,
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
  message: { message: "Too many attempts, please try again later" },
});

// ✅ Serve static files (VERY IMPORTANT)
app.use(express.static(path.join(__dirname, "public")));

// Admin-uploaded scenario images. Names are random, only JPEG/PNG/WebP are ever written,
// and CORP is relaxed so the web build (another origin) can display them.
app.use(
  "/uploads",
  (req, res, next) => {
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    next();
  },
  express.static(UPLOAD_ROOT, { index: false, dotfiles: "deny" })
);

// Routes
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/adventures/enter-code", codeLimiter);
app.use("/api/adventures", adventureRoutes);
app.use("/api/club/join", codeLimiter);
app.use("/api/club", clubRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/vanguardians", vanguardianRoutes);
app.use("/api/scenarios", scenarioRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/chat", chatLimiter, chatRoutes);
app.use("/api/store", storeRoutes);
app.use("/api", arcgisRoutes);
// app.use("/products", productRoutes);

module.exports = app;