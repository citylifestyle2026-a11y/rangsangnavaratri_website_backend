const test = require("node:test");
const assert = require("node:assert/strict");

const { resolveAccess } = require("../utils/rbac");
const authorize = require("../middlewares/authorize.middleware");

test("assigned role permissions override a user's legacy permission cache", () => {
  const access = resolveAccess({
    role: "checker",
    roleId: {
      name: "Ticket Manager",
      permissions: [{ name: "read ticketType" }],
    },
    permissions: ["Entry Report"],
  });

  assert.deepEqual(access.permissionNames, ["read ticketType"]);
});

test("a missing assigned role cannot retain its cached permissions", () => {
  const access = resolveAccess({
    role: "checker",
    roleId: "deleted-role-id",
    permissions: ["Entry Report"],
  });

  assert.deepEqual(access.permissionNames, []);
});

test("a missing populated role cannot fall back to cached legacy permissions", () => {
  const access = resolveAccess(
    {
      role: "checker",
      roleId: null,
      permissions: ["Entry Report"],
    },
    "deleted-role-id"
  );

  assert.deepEqual(access.permissionNames, []);
});

test("unassigned legacy accounts retain their legacy permission mapping", () => {
  const access = resolveAccess({
    role: "checker",
    roleId: null,
    permissions: ["Entry Report"],
  });

  assert.deepEqual(access.permissionNames, ["read entryReport"]);
});

test("permission middleware denies missing grants and allows explicit grants", () => {
  const middleware = authorize.requirePermission("create event");
  let denied;
  middleware(
    { user: { role: "checker" }, permissionNames: ["read event"] },
    {},
    (error) => {
      denied = error;
    }
  );
  assert.equal(denied.statusCode, 403);

  let allowed = false;
  middleware(
    { user: { role: "checker" }, permissionNames: ["create event"] },
    {},
    (error) => {
      assert.equal(error, undefined);
      allowed = true;
    }
  );
  assert.equal(allowed, true);
});
