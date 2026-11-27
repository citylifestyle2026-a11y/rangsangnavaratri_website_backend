const mongoose = require("mongoose");
const AppError = require("./AppError");

// Names may contain letters, digits, spaces and _ . - (e.g. "read entryReport")
const NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 _.-]*$/;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parsePaging = (query = {}) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 1000);
  return { page, limit, skip: (page - 1) * limit };
};

const cleanName = (value, label) => {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";

  if (!name) {
    throw new AppError(`${label} name is required`, 400);
  }

  if (!NAME_PATTERN.test(name)) {
    throw new AppError(
      `${label} name can only contain letters, numbers, spaces, "_", "." and "-"`,
      400
    );
  }

  return name;
};

// Accepts an array (JSON) or a single value and returns a clean list of
// unique, valid ObjectId strings. Throws for anything that is not an id.
const cleanIds = (value, label = "id") => {
  const list = Array.isArray(value) ? value : value === undefined ? [] : [value];
  const unique = [...new Set(list.map(String))];

  const invalid = unique.filter((id) => !mongoose.isValidObjectId(id));
  if (invalid.length > 0) {
    throw new AppError(`Invalid ${label}`, 400);
  }

  return unique;
};

module.exports = { NAME_PATTERN, escapeRegex, parsePaging, cleanName, cleanIds };
