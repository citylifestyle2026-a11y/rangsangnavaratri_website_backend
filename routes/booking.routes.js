const express = require("express");
const router = express.Router();

const bookingController = require("../controllers/booking.controller");

const {
  createBookingValidation,
  validate,
} = require("../validators/booking.validator");

const { protect } = require("../middlewares/auth.middleware");
const { requirePermission } = require("../middlewares/authorize.middleware");
const { csvUpload } = require("../middlewares/upload.middleware");

router.use(protect);

// Create Booking
router.post(
  "/create",
  requirePermission("create booking"),
  createBookingValidation,
  validate,
  bookingController.createBooking
);

// Bulk Import Bookings via CSV
// Each row of the CSV is created as its own booking (line by line), and
// each successful booking automatically gets its registration link sent
// via WhatsApp — same as a normal single booking created through
// POST /create, since this reuses bookingService.createBooking internally.
router.post(
  "/import-csv",
  requirePermission("create booking"),
  csvUpload.single("file"),
  bookingController.importBookingsCsv
);

// Check a CSV before importing it (creates nothing) — warns about rows
// that share a mobile number.
router.post(
  "/import-csv/check",
  requirePermission("create booking"),
  csvUpload.single("file"),
  bookingController.checkBookingsCsv
);

// Get All Bookings
router.get(
  "/get-all-bookings",
  requirePermission("read booking"),
  bookingController.getAllBookings
);

// Export Bookings
router.get(
  "/export",
  requirePermission("read booking"),
  bookingController.exportBookingsController
);

// Delete Booking
router.delete(
  "/delete/:id",
  requirePermission("delete booking"),
  bookingController.deleteBooking
);

// Get Booking By ID
router.get(
  "/:id",
  requirePermission("read booking"),
  bookingController.getBookingById
);

module.exports = router;