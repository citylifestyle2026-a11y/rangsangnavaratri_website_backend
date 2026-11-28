const Expense = require("../models/expense.model");
const ExpenseTag = require("../models/expenseTag.model");
const ExpensePayment = require("../models/expensePayment.model");
const { createLedgerService } = require("../services/ledger.service");
const { createLedgerController } = require("../controllers/ledger.controller");
const { createLedgerRouter } = require("./ledger.routes");

const service = createLedgerService({
  label: "Expense",
  Entry: Expense,
  Tag: ExpenseTag,
  Payment: ExpensePayment,
});

const controller = createLedgerController({
  label: "Expense",
  paymentLabel: "Payment",
  service,
});

module.exports = createLedgerRouter(controller);
