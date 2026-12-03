const express = require("express");

const router = express.Router();

const bookingTicketController = require("../controllers/bookingTicket.controller");
const { protect } = require("../middlewares/auth.middleware");
const { requirePermission } = require("../middlewares/authorize.middleware");
const {
  registerUserValidation,
  validate,
} = require("../validators/bookingTicket.validation");

const auth = require("../middlewares/auth.middleware");
const upload = require("../middlewares/upload.middleware");

router.use(protect);

// ================= GET REGISTER USER (FOR EDIT PRE-FILL) =================
// Was previously missing entirely — the frontend's getRegisterUserApi
// (BookingUserModal.jsx) had no matching route, so that request always
// failed. Read-only, same `protect` gate as every other route in this
// file; no new validator needed since there is no body to validate.
router.get(
  "/register-user/:ticketId",
  requirePermission("read booking"),
  bookingTicketController.getRegisterUser
);

// ================= REGISTER / UPDATE USER =================
// Private Registration attendee-photo upload: uses the registration-
// specific 100 MB limit (see middlewares/upload.middleware.js), not the
// default 5 MB `upload` used by unrelated routes (Event image, User
// profile, etc.). Allowed image formats/types are unchanged.
router.put(
  "/register-user/:ticketId",
  requirePermission("update booking"),
  upload.registrationPhotoUpload.single("profileImage"),
  registerUserValidation,
  validate,
  bookingTicketController.registerUser
);

// ================= RESEND TICKET (WHATSAPP) =================

router.post(
  "/resend/:ticketId",
  requirePermission("update booking"),
  bookingTicketController.resendTicket
);


module.exports = router;