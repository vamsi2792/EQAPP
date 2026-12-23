const mongoose = require("mongoose");

const Adventure = require("../models/Adventure");

// Items the storefront shows but cannot sell yet.
const COMING_SOON = [
  { id: "players-handbook", title: "EarthQuest Player's Handbook", description: "The player's guide to the game." },
  { id: "gamesheets-pack", title: "EarthQuest Gamesheets Pack", description: "The Place Story and Environmental Mystery gamesheets." },
  { id: "gm-rulebook", title: "EarthQuest Game Mentor's Rulebook", description: "Everything a Game Mentor needs to run a session." },
  { id: "gm-screen", title: "EarthQuest Game Mentor's Screen", description: "A screen with the key rules at a glance." },
];

/**
 * What the website's storefront shows. Public: no sign-in needed to look.
 * `forSale` is true only when checkout would actually work for it, so the Buy button is never
 * offered for something Stripe cannot charge. Prices are not listed: Stripe shows the price.
 */
const listProducts = async () => {
  const adventures = await Adventure.find({
    slug: mongoose.trusted({ $exists: true, $ne: null }),
    isPublished: true,
  }).sort({ order: 1, createdAt: 1 });

  return {
    membership: {
      title: "EarthQuest Membership",
      description: "Create an account, build your Vanguardian profile, join the forum and become a Game Mentor.",
      forSale: Boolean(process.env.STRIPE_MEMBERSHIP_PRICE_ID),
    },
    adventures: adventures.map((a) => ({
      slug: a.slug,
      title: a.title,
      subtitle: a.subtitle || "",
      forSale: a.unlocked !== false && Boolean(a.stripePriceId),
    })),
    comingSoon: COMING_SOON,
  };
};

module.exports = { listProducts };
