const mongoose = require("mongoose");

/**
 * Crew (member)
 * crewNumber is the running "ID" shown in the list (1, 2, 3 ...).
 * crewCategoryId is required: every crew member belongs to a Crew Category.
 */
const crewSchema = new mongoose.Schema(
  {
    crewNumber: { type: Number, unique: true, index: true },

    eventId: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
    crewCategoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CrewCategory",
      required: [true, "Crew Category is required"],
    },

    quantity: { type: Number, required: true, min: 1 },
    name: { type: String, required: true, trim: true },
    mobileNumber: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: "" },
    description: { type: String, required: true, trim: true },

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

crewSchema.index({ isDeleted: 1, createdAt: -1 });

module.exports = mongoose.model("Crew", crewSchema);
