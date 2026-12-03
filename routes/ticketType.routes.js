const express = require("express");
const router = express.Router();

const ticketTypeController = require("../controllers/ticketType.controller");
const {
    createTicketTypeValidation,
    updateTicketTypeValidation,
    validate,
} = require("../validators/ticketType.validator");
const { protect } = require("../middlewares/auth.middleware");
const { requirePermission } = require("../middlewares/authorize.middleware");

router.use(protect);

router.get(
    "/events",
    requirePermission("read ticketType"),
    ticketTypeController.getTicketTypeEvents
);

// `protect` now runs first, matching the pattern used in event.routes.js —
// previously validation ran before auth, which meant an unauthenticated
// caller could trigger (and see) field-level validation errors.
router.post(
    "/create",
    requirePermission("create ticketType"),
    createTicketTypeValidation,
    validate,
    ticketTypeController.createTicketType
);
// get event 
router.get(
    "/get-all-ticket-types/:eventId",
    requirePermission("read ticketType"),
    ticketTypeController.getAllTicketTypes
);

// update api
router.put(
    "/update/:id",
    requirePermission("update ticketType"),
    updateTicketTypeValidation,
    validate,
    ticketTypeController.updateTicketType
);
// delete
router.delete(
    "/delete/:id",
    requirePermission("delete ticketType"),
    ticketTypeController.deleteTicketType
);
module.exports = router;