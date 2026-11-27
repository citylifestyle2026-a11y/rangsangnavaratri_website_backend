const mongoose = require("mongoose");
const AppError = require("../utils/AppError");

const CASE_INSENSITIVE_COLLATION = { locale: "en", strength: 2 };

// Fields the list API may sort by (allow-list, same convention as
// the other list services — anything else falls back to createdAt).
const SORTABLE_FIELDS = ["name", "amount", "createdAt", "updatedAt"];

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Builds the service of one ledger module (Expense or Income).
 *   label   - "Expense" | "Income" (used in messages)
 *   Entry   - the entries model       Tag - the tags model
 */
const createLedgerService = ({ label, Entry, Tag }) => {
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

  // ================= ENTRIES =================
  const createEntry = async (data, adminId) => {
    await assertTagExists(data.tag);

    const entry = await Entry.create({
      tag: data.tag,
      name: data.name,
      amount: round2(data.amount),
      description: data.description || "",
      createdBy: adminId,
    });

    return entry.populate("tag", "name");
  };

  // Supports: search (name / description / tag name), tag filter, sorting,
  // pagination. Also returns the `summary` shown at the top of the page.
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

    const sumOf = async (matchFilter) => {
      const [row] = await Entry.aggregate([
        { $match: matchFilter },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]);
      return round2(row?.total);
    };

    const [total, entries, grossTotal, grossPayment] = await Promise.all([
      Entry.countDocuments(filter),
      Entry.find(filter)
        .populate("tag", "name")
        .populate("createdBy", "name")
        .sort({ [sortField]: sortOrder, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      // Gross total = every active entry, whatever the filters are.
      sumOf(baseFilter),
      // Gross payment = the sum of the entries matching the current
      // search / tag filter (equals the gross total when no filter is set).
      sumOf(filter),
    ]);

    return {
      message: `${label}s fetched successfully`,
      data: entries,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
      summary: { grossTotal, grossPayment },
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

    if (data.tag !== undefined && String(data.tag) !== String(entry.tag)) {
      await assertTagExists(data.tag);
      entry.tag = data.tag;
    }

    if (data.name !== undefined) entry.name = data.name;
    if (data.amount !== undefined) entry.amount = round2(data.amount);
    if (data.description !== undefined) entry.description = data.description;

    await entry.save();

    return entry.populate([
      { path: "tag", select: "name" },
      { path: "createdBy", select: "name" },
    ]);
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

    return entry;
  };

  return {
    createTag,
    getAllTags,
    createEntry,
    getAllEntries,
    updateEntry,
    deleteEntry,
  };
};

module.exports = { createLedgerService };
