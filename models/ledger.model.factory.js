const mongoose = require("mongoose");

/**
 * Expense and Income are the same kind of module: a small list of TAGS
 * (e.g. "MUSIC BAND", "Partner Investment") plus ENTRIES that each belong
 * to one tag. These two builders create the Tag and Entry model of one
 * module, so expense.model.js / income.model.js stay tiny and can never
 * drift apart. Tags and entries of the two modules live in separate
 * collections (expensetags, expenses, incometags, incomes).
 */

const CASE_INSENSITIVE_COLLATION = { locale: "en", strength: 2 };

// ---------- Tag ----------
const buildTagModel = (modelName) => {
  const schema = new mongoose.Schema(
    {
      name: { type: String, required: [true, "Name is required"], trim: true },

      isDeleted: { type: Boolean, default: false },
      deletedAt: { type: Date, default: null },
      deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },

      createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
    },
    { timestamps: true }
  );

  // Case-insensitive unique name among ACTIVE tags only (a
  // soft-deleted tag never blocks reusing its name).
  schema.index(
    { name: 1 },
    {
      unique: true,
      collation: CASE_INSENSITIVE_COLLATION,
      partialFilterExpression: { isDeleted: false },
    }
  );

  return mongoose.model(modelName, schema);
};

// ---------- Entry ----------
const buildEntryModel = (modelName, tagModelName) => {
  const schema = new mongoose.Schema(
    {
      tag: {
        type: mongoose.Schema.Types.ObjectId,
        ref: tagModelName,
        required: [true, "Tag is required"],
      },

      name: { type: String, required: [true, "Name is required"], trim: true },

      amount: {
        type: Number,
        required: [true, "Amount is required"],
        min: [0.01, "Amount must be greater than 0"],
      },

      description: { type: String, trim: true, default: "" },

      isDeleted: { type: Boolean, default: false },
      deletedAt: { type: Date, default: null },
      deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },

      createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
    },
    { timestamps: true }
  );

  schema.index({ isDeleted: 1, createdAt: -1 });
  schema.index({ isDeleted: 1, tag: 1 });

  return mongoose.model(modelName, schema);
};

module.exports = { buildTagModel, buildEntryModel };
