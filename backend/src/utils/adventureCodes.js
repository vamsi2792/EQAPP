const generateCode = require("./generateCode");

/** The adventure's number, taken from its slug: eq1 -> "1". */
const adventureNumber = (adventure) => {
  const match = /(\d+)$/.exec(adventure.slug || "");
  return match ? match[1] : String(adventure.order || 0);
};

/** A code that starts with the adventure's number, e.g. "1-K7QX2M", so adventures never share one. */
const adventureCode = (adventure, length) => `${adventureNumber(adventure)}-${generateCode(length)}`;

module.exports = { adventureNumber, adventureCode };
