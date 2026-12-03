// Shared role / permission helpers.

// Anything that populates a user's role (ROLE_POPULATE below) needs these two
// models to be registered with Mongoose, so they are loaded here.
require("../models/role.model");
require("../models/permission.model");

// Every permission the application knows about. Written "<action> <resource>".
// scripts/seedRbac.js creates these (as system permissions) and gives all of
// them to the "admin" role.
const CRUD = ["read", "create", "update", "delete"];

const PERMISSION_CATALOG = [
  "read dashboard",
  ...["event", "ticketType", "booking", "contact", "crew", "crewCategory", "user", "role", "permission"].flatMap(
    (resource) => CRUD.map((action) => `${action} ${resource}`)
  ),
  "read entryReport",
  "scan qrPass",
];

// What the "checker" role gets out of the box (same two screens a Checker
// always had).
const CHECKER_DEFAULT_PERMISSIONS = ["read entryReport", "scan qrPass"];

// The two permission strings the app used before roles existed. The Entry
// Report / QR routes and the frontend still use them, so they are translated
// both ways instead of being changed everywhere at once.
const LEGACY_TO_NEW = {
  "Entry Report": "read entryReport",
  "QR Pass": "scan qrPass",
};

const NEW_TO_LEGACY = Object.fromEntries(
  Object.entries(LEGACY_TO_NEW).map(([legacy, next]) => [next, legacy])
);

const toLegacyPermissions = (names = []) =>
  names.map((name) => NEW_TO_LEGACY[name]).filter(Boolean);

/**
 * What a signed-in account may do.
 *   - Admin accounts: everything (permissionNames is null = "no limit").
 *   - Users with a Role: the role's permissions (roleId must be populated
 *     with its permissions).
 *   - Users without a Role yet (created before roles existed): their old
 *     `permissions` array, translated to the new names.
 */
const resolveAccess = (account, assignedRoleId = account?.roleId) => {
  if (!account) {
    return { permissionNames: [], legacyPermissions: [], roleName: null };
  }

  if (account.role === "admin") {
    return { permissionNames: null, legacyPermissions: [], roleName: "admin" };
  }

  const populatedRole =
    account.roleId && typeof account.roleId === "object" && account.roleId.name
      ? account.roleId
      : null;

  if (populatedRole) {
    const permissionNames = (populatedRole.permissions || [])
      .map((p) => (p && p.name ? p.name : null))
      .filter(Boolean);

    return {
      permissionNames,
      legacyPermissions: toLegacyPermissions(permissionNames),
      roleName: populatedRole.name,
    };
  }

  // A dangling roleId is not a legacy account: its former cached permission
  // array must not keep granting access after the role relationship is lost.
  if (assignedRoleId) {
    return { permissionNames: [], legacyPermissions: [], roleName: null };
  }

  const legacy = Array.isArray(account.permissions) ? account.permissions : [];

  return {
    permissionNames: legacy.map((p) => LEGACY_TO_NEW[p] || p),
    legacyPermissions: legacy,
    roleName: account.role || null,
  };
};

// Populate option that loads a User's role together with its permission names
const ROLE_POPULATE = {
  path: "roleId",
  select: "name permissions",
  populate: { path: "permissions", select: "name" },
};

module.exports = {
  PERMISSION_CATALOG,
  CHECKER_DEFAULT_PERMISSIONS,
  LEGACY_TO_NEW,
  NEW_TO_LEGACY,
  toLegacyPermissions,
  resolveAccess,
  ROLE_POPULATE,
};
