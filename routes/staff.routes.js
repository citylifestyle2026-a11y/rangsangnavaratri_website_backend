const express = require("express");
const router = express.Router();

const staffController = require("../controllers/staff.controller");
const { protect } = require("../middlewares/auth.middleware");
const { requirePermission } = require("../middlewares/authorize.middleware");
const upload = require("../middlewares/upload.middleware");
const {
  createStaffValidation,
  updateStaffValidation,
  validate,
} = require("../validators/staff.validator");

// Create Staff
// Uses the 100 MB image upload middleware (middlewares/upload.middleware.js),
// same as Admin profile and Registration photo uploads — the file is
// re-encoded to WEBP and compressed by uploadToLocal before it's ever
// written to disk.
router.post(
  "/",
  protect,
  requirePermission("create user"),
  upload.largeImageUpload.single("profileImage"),
  createStaffValidation,
  validate,
  staffController.createStaff
);
// get staff
router.get(
  "/",
  protect,
  requirePermission("read user"),
  staffController.getStaffList
);
// Update staff
// Same 100 MB image upload middleware as Create Staff above.
router.put(
  "/:id",
  protect,
  requirePermission("update user"),
  upload.largeImageUpload.single("profileImage"),
  updateStaffValidation,
  validate,
  staffController.updateStaff
);
// Delete staff
router.delete(
  "/:id",
  protect,
  requirePermission("delete user"),
  staffController.deleteStaff
);
module.exports = router;