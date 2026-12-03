const express = require("express");
const router = express.Router();

const permissionController = require("../controllers/permission.controller");
const { protect } = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");

// Admins pass requirePermission; other accounts need the matching grant on
// their current Role, resolved by protect from the database.
router.get(
  "/",
  protect,
  authorize.requirePermission("read permission"),
  permissionController.getPermissions
);
router.post(
  "/",
  protect,
  authorize.requirePermission("create permission"),
  permissionController.createPermission
);

// must stay above "/:id" so "delete-many" is not read as an id
router.post(
  "/delete-many",
  protect,
  authorize.requirePermission("delete permission"),
  permissionController.deleteManyPermissions
);

router.put(
  "/:id",
  protect,
  authorize.requirePermission("update permission"),
  permissionController.updatePermission
);
router.delete(
  "/:id",
  protect,
  authorize.requirePermission("delete permission"),
  permissionController.deletePermission
);

module.exports = router;
