const { body, validationResult } = require("express-validator");

// Shared by the Expense and Income routes.

const createTagValidation = [
  body("name").trim().notEmpty().withMessage("Tag name is required"),
];

const createEntryValidation = [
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
  body("tag").optional().isMongoId().withMessage("Invalid tag"),

  body("name").optional().trim().notEmpty().withMessage("Name is required"),

  body("amount")
    .optional()
    .isFloat({ gt: 0 })
    .withMessage("Amount must be greater than 0")
    .toFloat(),

  body("description").optional({ values: "falsy" }).trim(),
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
  validate,
};
