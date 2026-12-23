const express = require("express");
const router = express.Router();

const store = require("../services/store.service");

// Public list for the website's storefront.
router.get("/products", async (req, res) => {
  try {
    res.json(await store.listProducts());
  } catch (err) {
    console.error("Store products failed:", err.message);
    res.status(500).json({ message: "Could not load the storefront" });
  }
});

module.exports = router;
