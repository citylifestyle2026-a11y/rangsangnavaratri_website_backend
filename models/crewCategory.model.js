const mongoose = require("mongoose");

/**
 * CrewCategory
 * A small lookup list (e.g. "Dhol", "Security", "Stage") that every Crew
 * Member must belong to. Deleting is a soft delete, and a category that
 * still has crew members cannot be deleted.
 */
const crewCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },

    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },

    createdByModel: { type: String, enum: ["Admin", "User"], default: "Admin" },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "createdByModel",
      default: null,
    },
  },
  { timestamps: true }
);

// "Dhol" and "dhol" are the same category; a deleted category's name can be reused.
crewCategorySchema.index(
  { name: 1 },
  {
    unique: true,
    collation: { locale: "en", strength: 2 },
    partialFilterExpression: { isDeleted: false },
  }
);

module.exports = mongoose.model("CrewCategory", crewCategorySchema);
