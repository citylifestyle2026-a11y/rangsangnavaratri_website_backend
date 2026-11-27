const Permission = require("../models/permission.model");
const Role = require("../models/role.model");
const AppError = require("../utils/AppError");
const { escapeRegex, parsePaging, cleanName, cleanIds } = require("../utils/rbacHelpers");

// ================= LIST =================
const getPermissions = async (query) => {
  const { page, limit, skip } = parsePaging(query);
  const search = typeof query.search === "string" ? query.search.trim() : "";

  const filter = search ? { name: { $regex: escapeRegex(search), $options: "i" } } : {};

  const [permissions, total] = await Promise.all([
    Permission.find(filter).sort({ createdAt: 1, _id: 1 }).skip(skip).limit(limit),
    Permission.countDocuments(filter),
  ]);

  return {
    permissions,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
};

// ================= CREATE =================
const createPermission = async (data) => {
  const name = cleanName(data.name, "Permission");

  const exists = await Permission.findOne({ nameKey: name.toLowerCase() });
  if (exists) {
    throw new AppError("Permission already exists", 409);
  }

  const permission = await Permission.create({ name });

  // The admin role always holds every permission
  await Role.updateOne({ nameKey: "admin" }, { $addToSet: { permissions: permission._id } });

  return permission;
};

// ================= UPDATE =================
const updatePermission = async (id, data) => {
  const permission = await Permission.findById(id);
  if (!permission) {
    throw new AppError("Permission not found", 404);
  }

  const name = cleanName(data.name, "Permission");

  if (permission.isSystem && name.toLowerCase() !== permission.name.toLowerCase()) {
    throw new AppError(
      `"${permission.name}" is used by the application and cannot be renamed`,
      400
    );
  }

  const duplicate = await Permission.findOne({
    nameKey: name.toLowerCase(),
    _id: { $ne: id },
  });
  if (duplicate) {
    throw new AppError("Permission already exists", 409);
  }

  permission.name = name;
  await permission.save();

  return permission;
};

// ================= DELETE (one or many) =================
const deletePermissions = async (rawIds) => {
  const ids = cleanIds(rawIds, "permission id");

  if (ids.length === 0) {
    throw new AppError("Select at least one permission", 400);
  }

  const permissions = await Permission.find({ _id: { $in: ids } });

  if (permissions.length === 0) {
    throw new AppError("Permission not found", 404);
  }

  const system = permissions.find((p) => p.isSystem);
  if (system) {
    throw new AppError(
      `"${system.name}" is used by the application and cannot be deleted`,
      400
    );
  }

  const foundIds = permissions.map((p) => p._id);

  // A deleted permission must not linger inside any role
  await Role.updateMany(
    { permissions: { $in: foundIds } },
    { $pull: { permissions: { $in: foundIds } } }
  );
  await Permission.deleteMany({ _id: { $in: foundIds } });

  return { deleted: foundIds.length };
};

module.exports = {
  getPermissions,
  createPermission,
  updatePermission,
  deletePermissions,
};
