const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { validationResult } = require("express-validator");

const Event = require("../models/event.model");
const Income = require("../models/income.model");
const Expense = require("../models/expense.model");
const {
  createEntryValidation,
} = require("../validators/ledger.validator");
const { createLedgerService } = require("../services/ledger.service");
const {
  getDashboardFinancials,
} = require("../services/dashboard.service");

const validId = () => new mongoose.Types.ObjectId().toString();

const validateCreatePayload = async (body) => {
  const req = { body };
  await Promise.all(createEntryValidation.map((rule) => rule.run(req)));
  return validationResult(req).array();
};

test("Income and Expense records require an Event reference", () => {
  for (const Entry of [Income, Expense]) {
    const entry = new Entry({
      tag: new mongoose.Types.ObjectId(),
      name: "Test entry",
      amount: 10,
    });

    assert.ok(entry.validateSync().errors.eventId);
  }
});

test("ledger create validation rejects a missing Event ID", async () => {
  const errors = await validateCreatePayload({
    tag: validId(),
    name: "Test entry",
    amount: 10,
  });

  assert.ok(errors.some((error) => error.path === "eventId"));
});

test("ledger create validation rejects a malformed Event ID", async () => {
  const errors = await validateCreatePayload({
    eventId: "not-an-object-id",
    tag: validId(),
    name: "Test entry",
    amount: 10,
  });

  assert.ok(errors.some((error) => error.path === "eventId"));
});

test("ledger service rejects an Event that does not exist before creating an entry", async () => {
  const originalFindOne = Event.findOne;
  let created = false;
  Event.findOne = () => ({
    select: async () => null,
  });

  try {
    const service = createLedgerService({
      label: "Income",
      Entry: {
        create: async () => {
          created = true;
        },
      },
      Tag: {
        findOne: async () => ({ _id: validId() }),
      },
      Payment: {},
    });

    await assert.rejects(
      service.createEntry(
        {
          eventId: validId(),
          tag: validId(),
          name: "Test entry",
          amount: 10,
        },
        validId()
      ),
      { message: "Event not found" }
    );
    assert.equal(created, false);
  } finally {
    Event.findOne = originalFindOne;
  }
});

test("ledger list applies selected Event and legacy-unassigned filters to entries and totals", async () => {
  const eventId = validId();
  const filters = [];
  const Entry = {
    countDocuments: async (filter) => {
      filters.push(filter);
      return 0;
    },
    find: (filter) => {
      filters.push(filter);
      return {
        populate() {
          return this;
        },
        sort() {
          return this;
        },
        skip() {
          return this;
        },
        limit: async () => [],
      };
    },
    aggregate: async (pipeline) => {
      filters.push(pipeline[0].$match);
      return [];
    },
  };
  const service = createLedgerService({
    label: "Income",
    Entry,
    Tag: {},
    Payment: {},
  });

  await service.getAllEntries({ eventId });
  assert.ok(filters.every((filter) => String(filter.eventId) === eventId));

  filters.length = 0;
  await service.getAllEntries({ eventId: "unassigned" });
  assert.ok(filters.every((filter) => filter.eventId === null));
});

test("dashboard financial aggregation scopes each source to the selected Event", async () => {
  const eventId = new mongoose.Types.ObjectId();
  const Booking = require("../models/booking.model");
  const originalIncomeAggregate = Income.aggregate;
  const originalExpenseAggregate = Expense.aggregate;
  const originalBookingAggregate = Booking.aggregate;
  let incomePipeline;
  let expensePipeline;
  let bookingPipeline;

  Income.aggregate = async (pipeline) => {
    incomePipeline = pipeline;
    return [{ total: 20000 }];
  };
  Expense.aggregate = async (pipeline) => {
    expensePipeline = pipeline;
    return [{ total: 15000 }];
  };
  Booking.aggregate = async (pipeline) => {
    bookingPipeline = pipeline;
    return [{ total: 50000 }];
  };

  try {
    const financials = await getDashboardFinancials(eventId);

    assert.deepEqual(financials, {
      income: 20000,
      bookingIncome: 50000,
      expense: 15000,
      balance: 55000,
    });
    assert.equal(incomePipeline[0].$match.eventId, eventId);
    assert.equal(expensePipeline[0].$match.eventId, eventId);
    assert.equal(bookingPipeline[0].$match.eventId, eventId);
    assert.deepEqual(incomePipeline[1].$group.total, {
      $sum: { $ifNull: ["$amount", 0] },
    });
  } finally {
    Income.aggregate = originalIncomeAggregate;
    Expense.aggregate = originalExpenseAggregate;
    Booking.aggregate = originalBookingAggregate;
  }
});

test("dashboard financial aggregation preserves a negative final balance", async () => {
  const originalIncomeAggregate = Income.aggregate;
  const originalExpenseAggregate = Expense.aggregate;
  const Booking = require("../models/booking.model");
  const originalBookingAggregate = Booking.aggregate;

  Income.aggregate = async () => [{ total: 0 }];
  Expense.aggregate = async () => [{ total: 100 }];
  Booking.aggregate = async () => [];

  try {
    const financials = await getDashboardFinancials(
      new mongoose.Types.ObjectId()
    );
    assert.equal(financials.balance, -100);
  } finally {
    Income.aggregate = originalIncomeAggregate;
    Expense.aggregate = originalExpenseAggregate;
    Booking.aggregate = originalBookingAggregate;
  }
});
