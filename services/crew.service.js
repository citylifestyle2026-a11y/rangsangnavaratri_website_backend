const mongoose = require("mongoose");
const Crew = require("../models/crew.model");
const CrewCategory = require("../models/crewCategory.model");
const Event = require("../models/event.model");
const Counter = require("../models/counters.model");
const AppError = require("../utils/AppError");
const { escapeRegex, parsePaging } = require("../utils/rbacHelpers");

const POPULATE = [
  { path: "eventId", select: "title" },
  { path: "crewCategoryId", select: "name" },
  { path: "createdBy", select: "name" },
];

const text = (value) => (typeof value === "string" ? value.trim() : "");

const nextCrewNumber = async () => {
  const counter = await Counter.findOneAndUpdate(
    { name: "CREW" },
    { $inc: { sequence: 1 } },
    { new: true, upsert: true }
  );
  return counter.sequence;
};

// Checks the form and returns clean values. Every field is required except Email.
const cleanInput = async (data) => {
  const name = text(data.name).replace(/\s+/g, " ");
  const mobileNumber = text(data.mobileNumber);
  const email = text(data.email).toLowerCase();
  const description = text(data.description);
  const quantity = Number(data.quantity);

  if (!mongoose.isValidObjectId(data.eventId)) throw new AppError("Event is required", 400);
  if (!mongoose.isValidObjectId(data.crewCategoryId)) throw new AppError("Crew Category is required", 400);
  if (!Number.isInteger(quantity) || quantity < 1) throw new AppError("Qty must be a whole number, 1 or more", 400);
  if (!name) throw new AppError("Name is required", 400);
  if (!/^[0-9]{10}$/.test(mobileNumber)) throw new AppError("Mobile Number must be a valid 10-digit number", 400);
  if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new AppError("Email Id is not valid", 400);
  if (!description) throw new AppError("Description is required", 400);

  const [event, category] = await Promise.all([
    Event.findOne({ _id: data.eventId, isDeleted: { $ne: true } }),
    CrewCategory.findOne({ _id: data.crewCategoryId, isDeleted: false }),
  ]);
  if (!event) throw new AppError("Selected event does not exist", 400);
  if (!category) throw new AppError("Selected Crew Category does not exist", 400);

  return {
    eventId: data.eventId,
    crewCategoryId: data.crewCategoryId,
    quantity,
    name,
    mobileNumber,
    email,
    description,
  };
};

const findActive = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new AppError("Invalid Crew id", 400);

  const crew = await Crew.findOne({ _id: id, isDeleted: false });
  if (!crew) throw new AppError("Crew Member not found", 404);
  return crew;
};

// ================= LIST =================
// Filters: search (name / mobile / id), crewNumber, name, mobileNumber, eventId,
// crewCategoryId, fromDate, toDate (created date), page, limit.
const getCrew = async (query) => {
  const { page, limit, skip } = parsePaging(query);
  const filter = { isDeleted: false };

  const search = text(query.search);
  if (search) {
    const regex = { $regex: escapeRegex(search), $options: "i" };
    const or = [{ name: regex }, { mobileNumber: regex }];
    if (/^\d+$/.test(search)) or.push({ crewNumber: Number(search) });
    filter.$or = or;
  }

  // Filter card: Crew Id (exact ID shown in the list) and Name.
  if (/^\d+$/.test(text(query.crewNumber))) filter.crewNumber = Number(text(query.crewNumber));

  const nameFilter = text(query.name);
  if (nameFilter) filter.name = { $regex: escapeRegex(nameFilter), $options: "i" };

  const mobile = text(query.mobileNumber);
  if (mobile) filter.mobileNumber = { $regex: escapeRegex(mobile), $options: "i" };

  // Real ObjectIds (not strings): the Total Qty aggregate below does not
  // auto-cast like find() does, and would otherwise match nothing.
  if (query.eventId && mongoose.isValidObjectId(query.eventId)) {
    filter.eventId = new mongoose.Types.ObjectId(query.eventId);
  }
  if (query.crewCategoryId && mongoose.isValidObjectId(query.crewCategoryId)) {
    filter.crewCategoryId = new mongoose.Types.ObjectId(query.crewCategoryId);
  }

  const range = {};
  if (query.fromDate) {
    const from = new Date(query.fromDate);
    if (!Number.isNaN(from.getTime())) { from.setHours(0, 0, 0, 0); range.$gte = from; }
  }
  if (query.toDate) {
    const to = new Date(query.toDate);
    if (!Number.isNaN(to.getTime())) { to.setHours(23, 59, 59, 999); range.$lte = to; }
  }
  if (Object.keys(range).length) filter.createdAt = range;

  const [data, total, qtyAgg] = await Promise.all([
    Crew.find(filter).populate(POPULATE).sort({ crewNumber: -1 }).skip(skip).limit(limit),
    Crew.countDocuments(filter),
    Crew.aggregate([{ $match: filter }, { $group: { _id: null, qty: { $sum: "$quantity" } } }]),
  ]);

  return {
    data,
    total,
    totalQuantity: qtyAgg[0]?.qty || 0,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
};

// ================= CREATE =================
const createCrew = async (data, user) => {
  const clean = await cleanInput(data);

  const crew = await Crew.create({
    ...clean,
    crewNumber: await nextCrewNumber(),
    createdBy: user.id,
    createdByModel: user.role === "admin" ? "Admin" : "User",
  });

  return Crew.findById(crew._id).populate(POPULATE);
};

// ================= UPDATE =================
const updateCrew = async (id, data) => {
  const crew = await findActive(id);
  Object.assign(crew, await cleanInput(data));
  await crew.save();
  return Crew.findById(crew._id).populate(POPULATE);
};

// ================= DELETE (soft) =================
const deleteCrew = async (id) => {
  const crew = await findActive(id);
  crew.isDeleted = true;
  crew.deletedAt = new Date();
  await crew.save();
};

module.exports = { getCrew, createCrew, updateCrew, deleteCrew };
