const Role = require("../models/role.model");
const Permission = require("../models/permission.model");
const User = require("../models/user.model");
const AppError = require("../utils/AppError");
const { escapeRegex, parsePaging, cleanName, cleanIds } = require("../utils/rbacHelpers");

const populatePermissions = { path: "permissions", select: "name" };

// Every permission id must exist
const validatePermissionIds = async (rawIds) => {
  const ids = cleanIds(rawIds, "permission id");

  if (ids.length === 0) {
    throw new AppError("Select at least one permission", 400);
  }

  const count = await Permission.countDocuments({ _id: { $in: ids } });
  if (count !== ids.length) {
    throw new AppError("One or more selected permissions no longer exist", 400);
  }

  return ids;
};

// ================= LIST =================
const getRoles = async (query) => {
  const { page, limit, skip } = parsePaging(query);
  const search = typeof query.search === "string" ? query.search.trim() : "";

  const filter = search ? { name: { $regex: escapeRegex(search), $options: "i" } } : {};

  const [roles, total, totalPermissions] = await Promise.all([
    Role.find(filter)
      .populate(populatePermissions)
      .sort({ createdAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit),
    Role.countDocuments(filter),
    Permission.countDocuments(),
  ]);

  return {
    roles,
    totalPermissions,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
};

// ================= CREATE =================
const createRole = async (data) => {
  const name = cleanName(data.name, "Role");
  const permissions = await validatePermissionIds(data.permissions);

  const exists = await Role.findOne({ nameKey: name.toLowerCase() });
  if (exists) {
    throw new AppError("Role already exists", 409);
  }

  const role = await Role.create({ name, permissions });

  return role.populate(populatePermissions);
};

// ================= UPDATE =================
const updateRole = async (id, data) => {
  const role = await Role.findById(id).select("+nameKey");
  if (!role) {
    throw new AppError("Role not found", 404);
  }

  if (role.nameKey === "admin") {
    throw new AppError("The admin role always has every permission and cannot be edited", 400);
  }

  const name = cleanName(data.name, "Role");
  const permissions = await validatePermissionIds(data.permissions);

  if (role.isSystem && name.toLowerCase() !== role.name.toLowerCase()) {
    throw new AppError(`"${role.name}" is a built-in role and cannot be renamed`, 400);
  }

  const duplicate = await Role.findOne({ nameKey: name.toLowerCase(), _id: { $ne: id } });
  if (duplicate) {
    throw new AppError("Role already exists", 409);
  }

  role.name = name;
  role.permissions = permissions;
  await role.save();

  return role.populate(populatePermissions);
};

// ================= DELETE (one or many) =================
const deleteRoles = async (rawIds) => {
  const ids = cleanIds(rawIds, "role id");

  if (ids.length === 0) {
    throw new AppError("Select at least one role", 400);
  }

  const roles = await Role.find({ _id: { $in: ids } });
  if (roles.length === 0) {
    throw new AppError("Role not found", 404);
  }

  const system = roles.find((r) => r.isSystem);
  if (system) {
    throw new AppError(`"${system.name}" is a built-in role and cannot be deleted`, 400);
  }

  // A role that people still use cannot be deleted
  const inUse = await User.aggregate([
    { $match: { roleId: { $in: roles.map((r) => r._id) } } },
    { $group: { _id: "$roleId", count: { $sum: 1 } } },
  ]);

  if (inUse.length > 0) {
    const used = roles.find((r) => String(r._id) === String(inUse[0]._id));
    throw new AppError(
      `"${used.name}" is assigned to ${inUse[0].count} user(s). Change their role first`,
      409
    );
  }

  await Role.deleteMany({ _id: { $in: roles.map((r) => r._id) } });

  return { deleted: roles.length };
};

// ================= USED BY THE USER SERVICE =================
// Turns what the Create/Edit User form sends into a Role document.
//   - a Role id            -> that role (must exist)
//   - "checker" / nothing  -> the built-in "checker" role if it has been
//                             seeded, otherwise null (legacy behaviour)
const resolveRoleInput = async (input) => {
  const value = typeof input === "string" ? input.trim() : "";

  if (value && value !== "checker") {
    const role = await Role.findById(value).populate(populatePermissions);
    if (!role) {
      throw new AppError("Selected role does not exist", 400);
    }
    return role;
  }

  return Role.findOne({ nameKey: "checker" }).populate(populatePermissions);
};

module.exports = {
  getRoles,
  createRole,
  updateRole,
  deleteRoles,
  resolveRoleInput,
};
