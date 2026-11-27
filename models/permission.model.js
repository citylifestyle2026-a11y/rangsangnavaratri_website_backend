const mongoose = require("mongoose");

const { Schema } = mongoose;

/**
 * Permission
 * One thing a role may do, written as "<action> <resource>"
 * (e.g. "read booking", "scan qrPass"). Created from the Permission page.
 *
 * isSystem = true for the permissions the application code itself checks
 * (seeded by scripts/seedRbac.js). Those can't be renamed or deleted,
 * otherwise a screen would silently stop working.
 */
const permissionSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, "Permission name is required"],
      trim: true,
      minlength: [2, "Permission name must be at least 2 characters long"],
      maxlength: [60, "Permission name must not exceed 60 characters"],
    },

    // Lower-cased copy of `name`; the unique index lives here so
    // "Read Event" and "read event" count as the same permission.
    nameKey: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },

    guard: {
      type: String,
      default: "web",
      trim: true,
    },

    isSystem: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

permissionSchema.pre("validate", function setNameKey(next) {
  if (this.name) {
    this.nameKey = this.name.trim().toLowerCase();
  }
  next();
});

module.exports = mongoose.model("Permission", permissionSchema);
