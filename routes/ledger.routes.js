const express = require("express");

const { protect } = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const {
  createTagValidation,
  createEntryValidation,
  updateEntryValidation,
  addPaymentValidation,
  validate,
} = require("../validators/ledger.validator");

// Builds the router of one ledger module. `protect` runs first, then the
// admin-only check (money screens are Admin-only, same as the frontend's
// <ProtectedRoute adminOnly />), then validation.
//
// NOTE: the /tags/... routes are declared before the /:id/... routes so
// "tags" is never mistaken for an :id.
const createLedgerRouter = (controller) => {
  const router = express.Router();

  router.use(protect, authorize("admin"));

  router.post("/tags/create", createTagValidation, validate, controller.createTag);
  router.get("/tags/get-all", controller.getAllTags);

  router.post("/create", createEntryValidation, validate, controller.createEntry);
  router.get("/get-all", controller.getAllEntries);
  router.put("/:id/update", updateEntryValidation, validate, controller.updateEntry);
  router.delete("/:id/delete", controller.deleteEntry);

  // Installments of one entry
  router.post(
    "/:id/payments/create",
    addPaymentValidation,
    validate,
    controller.addPayment
  );
  router.get("/:id/payments/get-all", controller.getPayments);
  router.delete("/:id/payments/:paymentId/delete", controller.deletePayment);

  return router;
};

module.exports = { createLedgerRouter };
