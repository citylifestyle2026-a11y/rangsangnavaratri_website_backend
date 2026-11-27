const mongoose = require("mongoose");

const { Schema } = mongoose;

/**
 * Role
 * A named set of permissions that an Admin can give to a User.
 * isSystem = true for the built-in "admin" and "checker" roles
 * (seeded by scripts/seedRbac.js): they can't be deleted, and "admin"
 * can't be edited at all (it always holds every permission).
 */
const roleSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, "Role name is required"],
      trim: true,
      minlength: [2, "Role name must be at least 2 characters long"],
      maxlength: [50, "Role name must not exceed 50 characters"],
    },

    // Lower-cased copy of `name` for case-insensitive uniqueness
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

    permissions: [
      {
        type: Schema.Types.ObjectId,
        ref: "Permission",
      },
    ],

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

roleSchema.pre("validate", function setNameKey(next) {
  if (this.name) {
    this.nameKey = this.name.trim().toLowerCase();
  }
  next();
});

module.exports = mongoose.model("Role", roleSchema);
