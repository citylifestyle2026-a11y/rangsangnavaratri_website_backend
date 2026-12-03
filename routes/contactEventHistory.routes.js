const express = require("express");
const router = express.Router();

const { protect } = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const { requirePermission } = authorize;
const contactEventHistoryController = require("../controllers/contactEventHistory.controller");

const {
  createEventHistoryValidation,
  updateEventHistoryValidation,
  validate,
} = require("../validators/contactEventHistory.validator");

router.use(protect);

// Create Event History Entry
router.post(
  "/create",
  requirePermission("create contact"),
  createEventHistoryValidation,
  validate,
  contactEventHistoryController.createEventHistory
);

// Entry Report -> "Add to Event History" (admin only).
// GET  /sync-summary?eventId=   counts for the confirmation popup
// POST /sync-from-event         { eventId, ticketIds?, selectAll? } saves the
//                               Attended (selected) + Not Attended (booked,
//                               never scanned) rows for that event's edition.
router.get(
  "/sync-summary",
  authorize("admin"),
  contactEventHistoryController.getSyncSummary
);

router.post(
  "/sync-from-event",
  authorize("admin"),
  contactEventHistoryController.syncFromEvent
);

// Get All Event History (every contact) — supports
// ?contactId=&editionId=&status=&page=&limit=. Powers the standalone
// Sidebar "Event History" page.
router.get(
  "/get-all-event-history",
  requirePermission("read contact"),
  contactEventHistoryController.getAllEventHistory
);

// Get Event History for a Contact — supports ?page=&limit=
router.get(
  "/contact/:contactId",
  requirePermission("read contact"),
  contactEventHistoryController.getEventHistoryByContact
);

// Update Event History Entry
router.put(
  "/:id/update",
  requirePermission("update contact"),
  updateEventHistoryValidation,
  validate,
  contactEventHistoryController.updateEventHistory
);

// Delete Event History Entry (soft delete)
router.delete(
  "/:id/delete",
  requirePermission("delete contact"),
  contactEventHistoryController.deleteEventHistory
);

module.exports = router;
