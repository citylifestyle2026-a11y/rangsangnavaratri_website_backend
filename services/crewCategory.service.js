const mongoose = require("mongoose");
const CrewCategory = require("../models/crewCategory.model");
const Crew = require("../models/crew.model");
const AppError = require("../utils/AppError");
const { escapeRegex, parsePaging } = require("../utils/rbacHelpers");

const cleanText = (value) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";

const assertNameFree = async (name, ignoreId = null) => {
  const filter = { name, isDeleted: false };
  if (ignoreId) filter._id = { $ne: ignoreId };

  const exists = await CrewCategory.findOne(filter).collation({ locale: "en", strength: 2 });
  if (exists) throw new AppError("Crew Category already exists", 409);
};

const findActive = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new AppError("Invalid Crew Category id", 400);

  const category = await CrewCategory.findOne({ _id: id, isDeleted: false });
  if (!category) throw new AppError("Crew Category not found", 404);
  return category;
};

// ================= LIST =================
const getCrewCategories = async (query) => {
  const { page, limit, skip } = parsePaging(query);
  const search = typeof query.search === "string" ? query.search.trim() : "";

  const filter = { isDeleted: false };
  if (search) filter.name = { $regex: escapeRegex(search), $options: "i" };

  const [categories, total] = await Promise.all([
    CrewCategory.find(filter).populate("createdBy", "name").sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
    CrewCategory.countDocuments(filter),
  ]);

  // How many crew members use each category on this page
  const counts = await Crew.aggregate([
    { $match: { isDeleted: false, crewCategoryId: { $in: categories.map((c) => c._id) } } },
    { $group: { _id: "$crewCategoryId", count: { $sum: 1 } } },
  ]);
  const countById = new Map(counts.map((c) => [String(c._id), c.count]));

  return {
    categories: categories.map((c) => ({ ...c.toObject(), crewCount: countById.get(String(c._id)) || 0 })),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
};

// ================= CREATE =================
const createCrewCategory = async (data, user) => {
  const name = cleanText(data.name);
  if (!name) throw new AppError("Name is required", 400);

  await assertNameFree(name);

  return CrewCategory.create({
    name,
    description: cleanText(data.description),
    createdBy: user.id,
    createdByModel: user.role === "admin" ? "Admin" : "User",
  });
};

// ================= UPDATE =================
const updateCrewCategory = async (id, data) => {
  const category = await findActive(id);

  const name = cleanText(data.name);
  if (!name) throw new AppError("Name is required", 400);

  await assertNameFree(name, category._id);

  category.name = name;
  category.description = cleanText(data.description);
  await category.save();
  return category;
};

// ================= DELETE (soft) =================
const deleteCrewCategory = async (id) => {
  const category = await findActive(id);

  const inUse = await Crew.countDocuments({ crewCategoryId: category._id, isDeleted: false });
  if (inUse > 0) {
    throw new AppError(
      `${inUse} crew member${inUse > 1 ? "s use" : " uses"} this category. Move or delete them first.`,
      409
    );
  }

  category.isDeleted = true;
  category.deletedAt = new Date();
  await category.save();
};

module.exports = {
  getCrewCategories,
  createCrewCategory,
  updateCrewCategory,
  deleteCrewCategory,
};
