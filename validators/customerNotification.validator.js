const { body } = require("express-validator");

const publishNotificationValidation = [
  body("type").isIn(["coupon", "update"]).withMessage("Select a valid notification type"),
  body("title").trim().isLength({ min: 2, max: 120 }).withMessage("Title must be 2-120 characters"),
  body("message").trim().isLength({ min: 2, max: 2000 }).withMessage("Message must be 2-2000 characters"),
  body("couponCode")
    .if(body("type").equals("coupon"))
    .trim()
    .isLength({ min: 1, max: 40 })
    .withMessage("Coupon code is required (maximum 40 characters)"),
  body("customerIds").isArray({ min: 1, max: 300 }).withMessage("Select 1-300 customers"),
  body("customerIds.*").isMongoId().withMessage("Invalid customer selection"),
];

module.exports = { publishNotificationValidation };
