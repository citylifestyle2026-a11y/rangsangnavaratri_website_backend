const { body } = require("express-validator");
const { toLocalMobileSanitizer, mobileCustomValidator } = require("../utils/normalizeMobileNumber");

const nameValidation = body("name")
  .trim()
  .isLength({ min: 2, max: 100 })
  .bail()
  .matches(/^[A-Za-z .'-]+$/)
  .withMessage("Name may contain only letters, spaces, dots, apostrophes and hyphens");

const mobileValidation = body("mobile")
  .customSanitizer(toLocalMobileSanitizer)
  .custom(mobileCustomValidator("Mobile number must be exactly 10 digits starting with 6-9"));

const emailValidation = body("email")
  .optional({ values: "falsy" })
  .trim()
  .isEmail()
  .bail()
  .normalizeEmail();

const passwordValidation = body("password")
  .isLength({ min: 8, max: 64 })
  .withMessage("Password must be 8-64 characters")
  .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
  .withMessage("Password must include uppercase, lowercase and a digit");

const signupValidation = [
  nameValidation,
  mobileValidation,
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .bail()
    .isEmail()
    .withMessage("Enter a valid email address")
    .bail()
    .normalizeEmail(),
  passwordValidation,
  body("confirmPassword").custom((value, { req }) => {
    if (value !== req.body.password) throw new Error("Passwords do not match");
    return true;
  }),
];

const loginValidation = [
  body("password").isLength({ min: 1 }).withMessage("Password is required"),
  body("identifier")
    .optional()
    .trim(),
  body().custom((value) => {
    if (!value.mobile && !value.email && !value.identifier) {
      throw new Error("Mobile or email is required");
    }
    return true;
  }),
];

const profileValidation = [
  body("name")
    .trim()
    .isLength({ min: 2, max: 100 })
    .bail()
    .matches(/^[A-Za-z .'-]+$/)
    .withMessage("Name may contain only letters, spaces, dots, apostrophes and hyphens"),
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .bail()
    .isEmail()
    .withMessage("Enter a valid email address")
    .bail()
    .customSanitizer((value) => value.toLowerCase()),
  body("removeImage")
    .optional({ values: "falsy" })
    .isIn(["true", "false"])
    .withMessage("removeImage must be true or false"),
];

const changePasswordValidation = [
  body("currentPassword")
    .isString()
    .notEmpty()
    .withMessage("Current password is required"),
  body("newPassword")
    .isLength({ min: 8, max: 64 })
    .withMessage("Password must be 8-64 characters")
    .bail()
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage("Password must include uppercase, lowercase and a digit"),
  body("confirmPassword").custom((value, { req }) => {
    if (value !== req.body.newPassword) throw new Error("Passwords do not match");
    return true;
  }),
];

const mobileVerificationOtpValidation = [
  body("otp")
    .trim()
    .matches(/^\d{6}$/)
    .withMessage("Enter a valid 6-digit verification code"),
];

const transferValidation = [
  nameValidation,
  body("mobileNumber")
    .customSanitizer(toLocalMobileSanitizer)
    .custom(mobileCustomValidator("Mobile number must be exactly 10 digits starting with 6-9")),
  body("email").optional({ values: "falsy" }).trim().isEmail().normalizeEmail(),
];

const forgotPasswordValidation = [
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .bail()
    .isEmail()
    .withMessage("Enter a valid email address")
    .bail()
    .normalizeEmail(),
];

const verifyResetOtpValidation = [
  ...forgotPasswordValidation,
  body("otp")
    .trim()
    .isLength({ min: 6, max: 6 })
    .withMessage("OTP must be 6 digits")
    .bail()
    .isNumeric()
    .withMessage("OTP must be numeric"),
];

const customerResetPasswordValidation = [
  body("resetToken")
    .trim()
    .isLength({ min: 64, max: 64 })
    .withMessage("Invalid or expired reset token")
    .bail()
    .isHexadecimal()
    .withMessage("Invalid or expired reset token"),
  body("newPassword")
    .isLength({ min: 8, max: 64 })
    .withMessage("Password must be 8-64 characters")
    .bail()
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage("Password must include uppercase, lowercase and a digit"),
  body("confirmPassword")
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) throw new Error("Passwords do not match");
      return true;
    }),
];

module.exports = {
  signupValidation,
  loginValidation,
  profileValidation,
  changePasswordValidation,
  mobileVerificationOtpValidation,
  transferValidation,
  forgotPasswordValidation,
  verifyResetOtpValidation,
  customerResetPasswordValidation,
};
