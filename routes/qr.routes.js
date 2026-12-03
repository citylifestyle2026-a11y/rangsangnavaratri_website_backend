const express = require("express");

const router = express.Router();

const { protect } = require("../middlewares/auth.middleware");
const { requirePermission } = require("../middlewares/authorize.middleware");
const qrController = require("../controllers/qr.controller");
const {
  verifyQrValidation,
  checkInQrValidation,
  faceMatchValidation,
  faceCheckInValidation,
  validate,
} = require("../validators/qr.validation");

router.use(protect);

// verfiy
router.post(
  "/verify",
  requirePermission("scan qrPass"),
  verifyQrValidation,
  validate,
  qrController.verifyQr
);
//  check-in
router.post(
  "/check-in",
  requirePermission("scan qrPass"),
  checkInQrValidation,
  validate,
  qrController.checkInQr
);

// face scan: search by face (nothing is checked in)
router.post(
  "/face-match",
  requirePermission("scan qrPass"),
  faceMatchValidation,
  validate,
  qrController.faceMatch
);
// face scan: check in the ticket the staff app got from /face-match
router.post(
  "/face-check-in",
  requirePermission("scan qrPass"),
  faceCheckInValidation,
  validate,
  qrController.faceCheckIn
);
module.exports = router;