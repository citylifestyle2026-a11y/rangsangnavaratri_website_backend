const express = require("express");
const { getDashboardSummary } = require("../controllers/dashboard.controller");
const { protect } = require("../middlewares/auth.middleware");
const { requirePermission } = require("../middlewares/authorize.middleware");

const router = express.Router();

router.get("/summary", protect, requirePermission("read dashboard"), getDashboardSummary);

module.exports = router;