// Express handlers of one ledger module (Expense or Income), built on top of
// the service from services/ledger.service.js. Same conventions as
// the other admin controllers: the admin id always comes from req.user.
//   label        - "Expense" | "Income"
//   paymentLabel - wording used in the payment messages
//                  ("Payment" for an expense, "Received amount" for an income)
const createLedgerController = ({ label, paymentLabel = "Payment", service }) => ({
  createTag: async (req, res, next) => {
    try {
      const tag = await service.createTag(req.body, req.user.id);

      return res.status(201).json({
        success: true,
        message: "Tag created successfully",
        data: tag,
      });
    } catch (error) {
      next(error);
    }
  },

  getAllTags: async (req, res, next) => {
    try {
      const tags = await service.getAllTags();

      return res.status(200).json({
        success: true,
        message: "Tags fetched successfully",
        data: tags,
      });
    } catch (error) {
      next(error);
    }
  },

  createEntry: async (req, res, next) => {
    try {
      const entry = await service.createEntry(req.body, req.user.id);

      return res.status(201).json({
        success: true,
        message: `${label} created successfully`,
        data: entry,
      });
    } catch (error) {
      next(error);
    }
  },

  getAllEntries: async (req, res, next) => {
    try {
      const result = await service.getAllEntries(req.query);

      return res.status(200).json({
        success: true,
        message: result.message,
        data: result.data,
        pagination: result.pagination,
        summary: result.summary,
      });
    } catch (error) {
      next(error);
    }
  },

  updateEntry: async (req, res, next) => {
    try {
      const entry = await service.updateEntry(req.params.id, req.body);

      return res.status(200).json({
        success: true,
        message: `${label} updated successfully`,
        data: entry,
      });
    } catch (error) {
      next(error);
    }
  },

  deleteEntry: async (req, res, next) => {
    try {
      const entry = await service.deleteEntry(req.params.id, req.user.id);

      return res.status(200).json({
        success: true,
        message: `${label} deleted successfully`,
        data: entry,
      });
    } catch (error) {
      next(error);
    }
  },

  // ----- installments of one entry -----
  addPayment: async (req, res, next) => {
    try {
      const { payment, entry } = await service.addPayment(
        req.params.id,
        req.body,
        req.user.id
      );

      return res.status(201).json({
        success: true,
        message: `${paymentLabel} added successfully`,
        data: payment,
        entry,
      });
    } catch (error) {
      next(error);
    }
  },

  getPayments: async (req, res, next) => {
    try {
      const { payments, entry } = await service.getPayments(req.params.id);

      return res.status(200).json({
        success: true,
        message: `${paymentLabel}s fetched successfully`,
        data: payments,
        entry,
      });
    } catch (error) {
      next(error);
    }
  },

  deletePayment: async (req, res, next) => {
    try {
      const entry = await service.deletePayment(
        req.params.id,
        req.params.paymentId,
        req.user.id
      );

      return res.status(200).json({
        success: true,
        message: `${paymentLabel} deleted successfully`,
        entry,
      });
    } catch (error) {
      next(error);
    }
  },
});

module.exports = { createLedgerController };
