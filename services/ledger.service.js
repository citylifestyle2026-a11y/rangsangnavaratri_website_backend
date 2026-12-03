const mongoose = require("mongoose");
const AppError = require("../utils/AppError");
const Event = require("../models/event.model");

const CASE_INSENSITIVE_COLLATION = { locale: "en", strength: 2 };

// Fields the list API may sort by (allow-list, same convention as
// the other list services — anything else falls back to createdAt).
const SORTABLE_FIELDS = ["name", "amount", "createdAt", "updatedAt"];

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// "Rs. 1,234.50" (for error messages)
const formatRs = (n) =>
  `Rs. ${round2(n).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

// An entry as the frontend receives it: the stored fields plus the three
// values worked out from them.
//   paidAmount    total of its payments
//   pendingAmount amount - paidAmount (never below 0)
//   status        "unpaid" | "partial" | "paid"
const presentEntry = (doc) => {
  const entry = doc.toObject ? doc.toObject() : { ...doc };
  const amount = round2(entry.amount);
  const paidAmount = round2(entry.paidAmount);
  const pendingAmount = Math.max(round2(amount - paidAmount), 0);

  let status = "partial";
  if (paidAmount <= 0) status = "unpaid";
  else if (pendingAmount <= 0) status = "paid";

  return { ...entry, paidAmount, pendingAmount, status };
};

/**
 * Builds the service of one ledger module (Expense or Income).
 *   label   - "Expense" | "Income" (used in messages)
 *   Entry   - the entries model       Tag - the tags model
 *   Payment - the payments model (an Expense is PAID, an Income is RECEIVED,
 *             in installments)
 */
const createLedgerService = ({ label, Entry, Tag, Payment }) => {
  const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

  // ================= TAGS =================
  const createTag = async (data, adminId) => {
    const name = String(data.name || "").trim();

    const existing = await Tag.findOne({
      isDeleted: { $ne: true },
      name,
    }).collation(CASE_INSENSITIVE_COLLATION);

    if (existing) {
      throw new AppError("Tag name already exists", 400);
    }

    return Tag.create({ name, createdBy: adminId });
  };

  // Tags are a short dropdown list, so no pagination.
  const getAllTags = async () => {
    const tags = await Tag.find({ isDeleted: { $ne: true } })
      .select("name createdAt")
      .sort({ createdAt: -1 });

    return tags;
  };

  const assertTagExists = async (tagId) => {
    if (!isValidId(tagId)) {
      throw new AppError("Invalid tag", 400);
    }

    const tag = await Tag.findOne({ _id: tagId, isDeleted: { $ne: true } });

    if (!tag) {
      throw new AppError("Tag not found", 404);
    }
  };

  const assertEventExists = async (eventId) => {
    if (!eventId) {
      throw new AppError("Event is required", 400);
    }
    if (!isValidId(eventId)) {
      throw new AppError("Invalid event ID", 400);
    }

    const event = await Event.findOne({
      _id: eventId,
      isDeleted: { $ne: true },
    }).select("_id");

    if (!event) {
      throw new AppError("Event not found", 404);
    }
  };

  // ================= ENTRIES =================
  const createEntry = async (data, adminId) => {
    await assertTagExists(data.tag);
    await assertEventExists(data.eventId);

    const entry = await Entry.create({
      eventId: data.eventId,
      tag: data.tag,
      name: data.name,
      amount: round2(data.amount),
      description: data.description || "",
      createdBy: adminId,
    });

    await entry.populate([
      { path: "tag", select: "name" },
      { path: "eventId", select: "title" },
    ]);

    return presentEntry(entry);
  };

  // Supports: search (name / description / tag name), Event and tag filters,
  // sorting, pagination. Also returns the `summary` shown at the top.
  const getAllEntries = async (query) => {
    const page = Math.max(parseInt(query.page) || 1, 1);
    const limit = Math.max(parseInt(query.limit) || 10, 1);
    const search = (query.search || "").trim();

    const sortField = SORTABLE_FIELDS.includes(query.sortBy)
      ? query.sortBy
      : "createdAt";
    const sortOrder = query.sortOrder === "asc" ? 1 : -1;

    const baseFilter = { isDeleted: { $ne: true } };
    const filter = { ...baseFilter };

    if (query.eventId === "unassigned") {
      filter.eventId = null;
    } else if (query.eventId) {
      if (!isValidId(query.eventId)) {
        throw new AppError("Invalid event ID", 400);
      }
      filter.eventId = new mongoose.Types.ObjectId(query.eventId);
    }

    if (query.tag) {
      if (!isValidId(query.tag)) {
        throw new AppError("Invalid tag", 400);
      }
      filter.tag = new mongoose.Types.ObjectId(query.tag);
    }

    if (search) {
      const regex = { $regex: escapeRegex(search), $options: "i" };

      // Let the search box also find entries by their TAG's name.
      const matchingTags = await Tag.find({
        isDeleted: { $ne: true },
        name: regex,
      }).select("_id");

      filter.$or = [
        { name: regex },
        { description: regex },
        ...(matchingTags.length
          ? [{ tag: { $in: matchingTags.map((t) => t._id) } }]
          : []),
      ];
    }

    // Totals of the entries matching the current Tag / Search filter (no
    // filter = every active entry):
    //   grossTotal   sum of the amounts
    //   grossPayment sum of what has been paid (expense) / received (income)
    //   grossPending grossTotal - grossPayment
    const sumsOf = async (matchFilter) => {
      const [row] = await Entry.aggregate([
        { $match: matchFilter },
        {
          $group: {
            _id: null,
            total: { $sum: "$amount" },
            paid: { $sum: { $ifNull: ["$paidAmount", 0] } },
          },
        },
      ]);

      const grossTotal = round2(row?.total);
      const grossPayment = round2(row?.paid);

      return {
        grossTotal,
        grossPayment,
        grossPending: Math.max(round2(grossTotal - grossPayment), 0),
      };
    };

    const [total, entries, summary] = await Promise.all([
      Entry.countDocuments(filter),
      Entry.find(filter)
        .populate("tag", "name")
        .populate("eventId", "title")
        .populate("createdBy", "name")
        .sort({ [sortField]: sortOrder, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      sumsOf(filter),
    ]);

    return {
      message: `${label}s fetched successfully`,
      data: entries.map(presentEntry),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
      summary,
    };
  };

  const updateEntry = async (id, data) => {
    if (!isValidId(id)) {
      throw new AppError(`Invalid ${label} ID`, 400);
    }

    const entry = await Entry.findOne({ _id: id, isDeleted: { $ne: true } });

    if (!entry) {
      throw new AppError(`${label} not found`, 404);
    }

    if (data.eventId !== undefined) {
      await assertEventExists(data.eventId);
      entry.eventId = data.eventId;
    } else if (!entry.eventId) {
      throw new AppError("Event is required to assign this legacy entry", 400);
    }

    if (data.tag !== undefined && String(data.tag) !== String(entry.tag)) {
      await assertTagExists(data.tag);
      entry.tag = data.tag;
    }

    if (data.name !== undefined) entry.name = data.name;
    if (data.amount !== undefined) {
      const amount = round2(data.amount);

      // Money has already been paid / received against this entry
      if (amount < round2(entry.paidAmount) - 0.005) {
        throw new AppError(
          `Amount can't be less than the ${formatRs(entry.paidAmount)} already paid`,
          400
        );
      }

      entry.amount = amount;
    }
    if (data.description !== undefined) entry.description = data.description;

    await entry.save();

    await entry.populate([
      { path: "tag", select: "name" },
      { path: "eventId", select: "title" },
      { path: "createdBy", select: "name" },
    ]);

    return presentEntry(entry);
  };

  // Soft delete (isDeleted / deletedAt / deletedBy), same pattern as other modules.
  const deleteEntry = async (id, adminId) => {
    if (!isValidId(id)) {
      throw new AppError(`Invalid ${label} ID`, 400);
    }

    const entry = await Entry.findOne({ _id: id, isDeleted: { $ne: true } });

    if (!entry) {
      throw new AppError(`${label} not found`, 404);
    }

    entry.isDeleted = true;
    entry.deletedAt = new Date();
    entry.deletedBy = adminId;

    await entry.save();

    // Its payments go with it (they no longer count in any total)
    await Payment.updateMany(
      { entry: entry._id, isDeleted: { $ne: true } },
      { $set: { isDeleted: true, deletedAt: entry.deletedAt, deletedBy: adminId } }
    );

    return entry;
  };

  // ================= PAYMENTS (installments of one entry) =================
  const findActiveEntry = async (id) => {
    if (!isValidId(id)) {
      throw new AppError(`Invalid ${label} ID`, 400);
    }

    const entry = await Entry.findOne({ _id: id, isDeleted: { $ne: true } })
      .populate("tag", "name")
      .populate("eventId", "title")
      .populate("createdBy", "name");

    if (!entry) {
      throw new AppError(`${label} not found`, 404);
    }

    return entry;
  };

  const addPayment = async (entryId, data, adminId) => {
    const entry = await findActiveEntry(entryId);
    if (!entry.eventId) {
      throw new AppError("Assign an Event before recording a payment", 400);
    }

    const amount = round2(data.amount);
    if (!(amount > 0)) {
      throw new AppError("Amount must be greater than 0", 400);
    }

    // YYYY-MM-DD, stored as midnight UTC so the date never shifts
    const paymentDate = new Date(`${data.paymentDate}T00:00:00.000Z`);
    if (Number.isNaN(paymentDate.getTime())) {
      throw new AppError("Invalid date", 400);
    }

    // One atomic step: add to paidAmount ONLY IF the total stays within the
    // entry's amount. Two payments sent at the same moment can therefore never
    // add up to more than the amount. (0.005 = half a paisa of rounding room.)
    const updated = await Entry.findOneAndUpdate(
      {
        _id: entry._id,
        isDeleted: { $ne: true },
        $expr: {
          $lte: [
            { $add: [{ $ifNull: ["$paidAmount", 0] }, amount] },
            { $add: ["$amount", 0.005] },
          ],
        },
      },
      { $inc: { paidAmount: amount } },
      { new: true }
    )
      .populate("tag", "name")
      .populate("createdBy", "name");

    if (!updated) {
      const pending = Math.max(round2(entry.amount - round2(entry.paidAmount)), 0);

      throw new AppError(
        pending <= 0
          ? `This ${label.toLowerCase()} is already fully settled`
          : `Amount can't be more than the pending ${formatRs(pending)}`,
        400
      );
    }

    let payment;
    try {
      payment = await Payment.create({
        entry: entry._id,
        amount,
        paymentDate,
        mode: data.mode || "cash",
        note: data.note || "",
        createdBy: adminId,
      });
    } catch (error) {
      // Undo the increase so the entry never shows money that has no payment
      await Entry.updateOne({ _id: entry._id }, { $inc: { paidAmount: -amount } });
      throw error;
    }

    await payment.populate("createdBy", "name");

    return { payment, entry: presentEntry(updated) };
  };

  const getPayments = async (entryId) => {
    const entry = await findActiveEntry(entryId);

    const payments = await Payment.find({ entry: entry._id, isDeleted: { $ne: true } })
      .populate("createdBy", "name")
      .sort({ paymentDate: -1, createdAt: -1 });

    // Safety net: the entry's paidAmount must equal its payments. If they
    // ever disagree (e.g. the server stopped half-way), fix it here.
    const actualPaid = round2(payments.reduce((sum, p) => sum + p.amount, 0));
    if (Math.abs(actualPaid - round2(entry.paidAmount)) > 0.005) {
      entry.paidAmount = actualPaid;
      await Entry.updateOne({ _id: entry._id }, { $set: { paidAmount: actualPaid } });
    }

    return { payments, entry: presentEntry(entry) };
  };

  const deletePayment = async (entryId, paymentId, adminId) => {
    await findActiveEntry(entryId);

    if (!isValidId(paymentId)) {
      throw new AppError("Invalid payment ID", 400);
    }

    // Claiming the payment is atomic, so two clicks on Delete can never take
    // the same amount off twice. Soft delete, like everything else here.
    const payment = await Payment.findOneAndUpdate(
      { _id: paymentId, entry: entryId, isDeleted: { $ne: true } },
      { $set: { isDeleted: true, deletedAt: new Date(), deletedBy: adminId } },
      { new: true }
    );

    if (!payment) {
      throw new AppError("Payment not found", 404);
    }

    const updated = await Entry.findOneAndUpdate(
      { _id: entryId },
      [
        {
          $set: {
            paidAmount: {
              $max: [0, { $subtract: [{ $ifNull: ["$paidAmount", 0] }, payment.amount] }],
            },
          },
        },
      ],
      { new: true }
    )
      .populate("tag", "name")
      .populate("createdBy", "name");

    return presentEntry(updated);
  };

  return {
    createTag,
    getAllTags,
    createEntry,
    getAllEntries,
    updateEntry,
    deleteEntry,
    addPayment,
    getPayments,
    deletePayment,
  };
};

module.exports = { createLedgerService };
