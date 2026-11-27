require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Permission = require("../models/permission.model");
const Role = require("../models/role.model");
const User = require("../models/user.model");
const { PERMISSION_CATALOG, CHECKER_DEFAULT_PERMISSIONS } = require("../utils/rbac");

// Creates (or refreshes) the permissions the application needs and the two
// built-in roles, then gives every existing Checker user the "checker" role.
// Safe to run any number of times: nothing is duplicated, and permissions /
// roles an Admin created from the screens are left alone.
//
//   npm run seed:rbac
const run = async () => {
  await connectDB();

  // ---------- permissions ----------
  let createdPermissions = 0;

  for (const name of PERMISSION_CATALOG) {
    const existing = await Permission.findOne({ nameKey: name.toLowerCase() });

    if (existing) {
      if (!existing.isSystem) {
        existing.isSystem = true;
        await existing.save();
      }
    } else {
      await Permission.create({ name, isSystem: true });
      createdPermissions += 1;
    }
  }

  const allPermissions = await Permission.find({}, "_id name");
  const idByName = new Map(allPermissions.map((p) => [p.name, p._id]));

  // ---------- roles ----------
  // admin: always every permission (including ones added later)
  await Role.findOneAndUpdate(
    { nameKey: "admin" },
    {
      $set: {
        name: "admin",
        nameKey: "admin",
        guard: "web",
        isSystem: true,
        permissions: allPermissions.map((p) => p._id),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  // checker: only the two screens a Checker always had. Created once; if an
  // Admin later edited the role's permissions, those edits are kept.
  const checkerDefaults = CHECKER_DEFAULT_PERMISSIONS.map((n) => idByName.get(n)).filter(Boolean);

  await Role.findOneAndUpdate(
    { nameKey: "checker" },
    {
      $setOnInsert: {
        name: "checker",
        nameKey: "checker",
        guard: "web",
        permissions: checkerDefaults,
      },
      $set: { isSystem: true },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const checkerRole = await Role.findOne({ nameKey: "checker" });

  // ---------- existing users ----------
  const migrated = await User.updateMany(
    { roleId: null },
    { $set: { roleId: checkerRole._id } }
  );

  console.log(`Permissions: ${PERMISSION_CATALOG.length} in catalog, ${createdPermissions} newly created.`);
  console.log('Roles: "admin" (all permissions) and "checker" are in place.');
  console.log(`Users moved to the "checker" role: ${migrated.modifiedCount}.`);

  await mongoose.connection.close();
  process.exit(0);
};

run().catch(async (error) => {
  console.error("RBAC seed failed:", error.message);
  try {
    await mongoose.connection.close();
  } catch (_) {
    /* ignore */
  }
  process.exit(1);
});
