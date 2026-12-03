const express = require("express");
const router = express.Router();

const upload = require("../middlewares/upload.middleware");
const { protect } = require("../middlewares/auth.middleware");
const { requirePermission } = require("../middlewares/authorize.middleware");

const eventController = require("../controllers/event.controller");

const {
  createEventValidation,
  updateEventValidation,
  deleteEventValidation,
  validate,
} = require("../validators/event.validator");

router.use(protect);

// Create Event
router.post(
  "/create",
  requirePermission("create event"),
  upload.single("image"),
  createEventValidation,
  validate,
  eventController.createEvent
);

// Get All Events
router.get(
  "/get-all-events",
  requirePermission("read event"),
  eventController.getAllEvents
);

// Get Event By Id
router.get(
  "/:id",
  requirePermission("read event"),
  eventController.getEventById
);

// Update Event
router.put(
  "/:id/update",
  requirePermission("update event"),
  upload.single("image"),
  updateEventValidation,
  validate,
  eventController.updateEvent
);

// Delete Event
// Body must include { email, password } for the currently authenticated
// account — verified in eventController.deleteEvent after the delete
// permission check and before the existing delete transaction runs.
router.delete(
  "/:id/delete",
  requirePermission("delete event"),
  deleteEventValidation,
  validate,
  eventController.deleteEvent
);

// Change Event Status
router.patch(
  "/:id/status",
  requirePermission("update event"),
  eventController.changeEventStatus
);
module.exports = router;