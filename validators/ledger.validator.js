const { body, validationResult } = require("express-validator");

// Shared by the Expense and Income routes.

const createTagValidation = [
  body("name").trim().notEmpty().withMessage("Tag name is required"),
];

const createEntryValidation = [
  body("eventId")
    .notEmpty()
    .withMessage("Event is required")
    .bail()
    .isMongoId()
    .withMessage("Invalid event"),

  body("tag")
    .notEmpty()
    .withMessage("Tag is required")
    .bail()
    .isMongoId()
    .withMessage("Invalid tag"),

  body("name").trim().notEmpty().withMessage("Name is required"),

  body("amount")
    .notEmpty()
    .withMessage("Amount is required")
    .bail()
    .isFloat({ gt: 0 })
    .withMessage("Amount must be greater than 0")
    .toFloat(),

  body("description").optional({ values: "falsy" }).trim(),
];

// Edit may send only a subset of fields.
const updateEntryValidation = [
  body("eventId").optional().isMongoId().withMessage("Invalid event"),

  body("tag").optional().isMongoId().withMessage("Invalid tag"),

  body("name").optional().trim().notEmpty().withMessage("Name is required"),

  body("amount")
    .optional()
    .isFloat({ gt: 0 })
    .withMessage("Amount must be greater than 0")
    .toFloat(),

  body("description").optional({ values: "falsy" }).trim(),
];

// One installment: an Expense is PAID, an Income is RECEIVED.
const addPaymentValidation = [
  body("amount")
    .notEmpty()
    .withMessage("Amount is required")
    .bail()
    .isFloat({ gt: 0 })
    .withMessage("Amount must be greater than 0")
    .toFloat(),

  body("paymentDate")
    .notEmpty()
    .withMessage("Date is required")
    .bail()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage("Date must be in YYYY-MM-DD format")
    .bail()
    .isISO8601({ strict: true })
    .withMessage("Invalid date"),

  body("mode")
    .optional({ values: "falsy" })
    .isIn(["cash", "upi", "bank", "cheque"])
    .withMessage("Mode must be cash, upi, bank or cheque"),

  body("note")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 500 })
    .withMessage("Note must not exceed 500 characters"),
];

// Same response shape as the other validators: first error as
// `message` (what the frontend reads) plus the full `errors` array.
const validate = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const errorList = errors.array();

    return res.status(400).json({
      success: false,
      message: errorList[0].msg,
      errors: errorList,
    });
  }

  next();
};

module.exports = {
  createTagValidation,
  createEntryValidation,
  updateEntryValidation,
  addPaymentValidation,
  validate,
};
