const express = require("express");
const router = express.Router();

const roleController = require("../controllers/role.controller");
const { protect } = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");

// Admins pass requirePermission; other accounts need the matching grant on
// their current Role, resolved by protect from the database.
router.get("/", protect, authorize.requirePermission("read role"), roleController.getRoles);
router.post("/", protect, authorize.requirePermission("create role"), roleController.createRole);

// must stay above "/:id" so "delete-many" is not read as an id
router.post(
  "/delete-many",
  protect,
  authorize.requirePermission("delete role"),
  roleController.deleteManyRoles
);

router.put("/:id", protect, authorize.requirePermission("update role"), roleController.updateRole);
router.delete("/:id", protect, authorize.requirePermission("delete role"), roleController.deleteRole);

module.exports = router;
