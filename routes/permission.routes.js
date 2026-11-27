const express = require("express");
const router = express.Router();

const permissionController = require("../controllers/permission.controller");
const { protect } = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");

// Permission management is for Admin accounts only.
router.use(protect, authorize("admin"));

router.get("/", permissionController.getPermissions);
router.post("/", permissionController.createPermission);

// must stay above "/:id" so "delete-many" is not read as an id
router.post("/delete-many", permissionController.deleteManyPermissions);

router.put("/:id", permissionController.updatePermission);
router.delete("/:id", permissionController.deletePermission);

module.exports = router;
