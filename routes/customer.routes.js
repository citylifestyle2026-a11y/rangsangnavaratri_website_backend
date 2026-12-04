const express = require("express");
const rateLimit = require("express-rate-limit");
const validateRequest = require("../middlewares/validate.middleware");
const upload = require("../middlewares/upload.middleware");
const {
  protectCustomer,
  requireVerifiedCustomerMobile,
} = require("../middlewares/customerAuth.middleware");
const { protect } = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const controller = require("../controllers/customer.controller");
const notificationController = require("../controllers/customerNotification.controller");
const { publishNotificationValidation } = require("../validators/customerNotification.validator");
const {
  signupValidation,
  loginValidation,
  profileValidation,
  changePasswordValidation,
  mobileVerificationOtpValidation,
  transferValidation,
  forgotPasswordValidation,
  verifyResetOtpValidation,
  customerResetPasswordValidation,
} = require("../validators/customer.validator");

const router = express.Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many attempts. Please try again later." },
});
const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many password reset attempts. Please try again later." },
});
const passwordChangeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many password change attempts. Please try again later." },
});
const mobileOtpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many verification code requests. Please try again later." },
});
const mobileOtpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many verification attempts. Please try again later." },
});

router.post("/signup", authLimiter, signupValidation, validateRequest, controller.signup);
router.post("/login", authLimiter, loginValidation, validateRequest, controller.login);
router.post("/mobile/send-otp", protectCustomer, mobileOtpSendLimiter, controller.sendMobileVerificationOtp);
router.post(
  "/mobile/verify-otp",
  protectCustomer,
  mobileOtpVerifyLimiter,
  mobileVerificationOtpValidation,
  validateRequest,
  controller.verifyMobileVerificationOtp
);
router.post("/forgot-password", passwordResetLimiter, forgotPasswordValidation, validateRequest, controller.forgotPassword);
router.post("/verify-reset-otp", passwordResetLimiter, verifyResetOtpValidation, validateRequest, controller.verifyResetOtp);
router.post("/reset-password", passwordResetLimiter, customerResetPasswordValidation, validateRequest, controller.resetPassword);
router.get("/me", protectCustomer, controller.getMe);
router.put(
  "/me",
  protectCustomer,
  upload.single("profileImage"),
  profileValidation,
  validateRequest,
  controller.updateMe
);
router.put("/change-password", passwordChangeLimiter, protectCustomer, changePasswordValidation, validateRequest, controller.changePassword);
router.get("/tickets", protectCustomer, requireVerifiedCustomerMobile, controller.getTickets);
router.post("/tickets/:ticketId/transfer", protectCustomer, requireVerifiedCustomerMobile, transferValidation, validateRequest, controller.transferTicket);
router.post("/tickets/:ticketId/cancel", protectCustomer, requireVerifiedCustomerMobile, controller.cancelTicket);
router.get("/notifications", protectCustomer, requireVerifiedCustomerMobile, notificationController.listNotifications);
router.patch("/notifications/read-all", protectCustomer, requireVerifiedCustomerMobile, notificationController.markAllRead);
router.patch("/notifications/:notificationId/read", protectCustomer, requireVerifiedCustomerMobile, notificationController.markRead);

router.get(
  "/admin/notifications/recipients",
  protect,
  authorize("admin"),
  notificationController.listRecipients
);
router.post(
  "/admin/notifications",
  protect,
  authorize("admin"),
  publishNotificationValidation,
  validateRequest,
  notificationController.publishNotification
);

module.exports = router;
