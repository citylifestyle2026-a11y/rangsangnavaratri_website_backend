const express = require("express");

const router = express.Router();

const entryReportController = require("../controllers/entryReport.controller");
const { protect } = require("../middlewares/auth.middleware");
const { requirePermission } = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");

const {
  getAllEntryReportValidation,
  exportEntryReportValidation,
} = require("../validators/entryReport.validation");
router.use(protect);

// get active events (for the Event dropdown)
router.get(
  "/active-events",
  requirePermission("read entryReport"),
  entryReportController.getActiveEvents
);
// get all entery report
router.get(
  "/get-all-entry-report",
  requirePermission("read entryReport"),
  getAllEntryReportValidation,
  validate,
  entryReportController.getAllEntryReports
);
// export excel
router.get(
  "/export",
  requirePermission("read entryReport"),
  exportEntryReportValidation,
  validate,
  entryReportController.exportEntryReport
);
module.exports = router;