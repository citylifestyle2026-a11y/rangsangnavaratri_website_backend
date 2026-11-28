const Income = require("../models/income.model");
const IncomeTag = require("../models/incomeTag.model");
const IncomePayment = require("../models/incomePayment.model");
const { createLedgerService } = require("../services/ledger.service");
const { createLedgerController } = require("../controllers/ledger.controller");
const { createLedgerRouter } = require("./ledger.routes");

const service = createLedgerService({
  label: "Income",
  Entry: Income,
  Tag: IncomeTag,
  Payment: IncomePayment,
});

const controller = createLedgerController({
  label: "Income",
  paymentLabel: "Received amount",
  service,
});

module.exports = createLedgerRouter(controller);
