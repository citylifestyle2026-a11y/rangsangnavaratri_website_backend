const Income = require("../models/income.model");
const IncomeTag = require("../models/incomeTag.model");
const { createLedgerService } = require("../services/ledger.service");
const { createLedgerController } = require("../controllers/ledger.controller");
const { createLedgerRouter } = require("./ledger.routes");

const service = createLedgerService({
  label: "Income",
  Entry: Income,
  Tag: IncomeTag,
});

const controller = createLedgerController({ label: "Income", service });

module.exports = createLedgerRouter(controller);
