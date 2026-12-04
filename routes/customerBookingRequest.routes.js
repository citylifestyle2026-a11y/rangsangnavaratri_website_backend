const express = require("express");
const mongoose = require("mongoose");
const { randomUUID } = require("crypto");
const rateLimit = require("express-rate-limit");
const Event = require("../models/event.model");
const TicketType = require("../models/ticketType.model");
const { protectCustomer } = require("../middlewares/customerAuth.middleware");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const { sendTextMessage } = require("../services/whatsapp.service");

const schema = new mongoose.Schema({
  customerId: { type: mongoose.Schema.Types.ObjectId, required: true },
  requestKey: String,
  bookingReference: { type: String, unique: true },
  eventId: mongoose.Schema.Types.ObjectId, eventName: String,
  passId: mongoose.Schema.Types.ObjectId, passName: String,
  pricePerPass: Number, quantity: Number, totalAmount: Number,
  customerName: String, whatsappNumber: String,
  bookingStatus: { type: String, default: "Requested" },
}, { timestamps: true });
schema.index({ customerId: 1, requestKey: 1 }, { unique: true });
const Request = mongoose.model("CustomerBookingRequest", schema);
const router = express.Router();
router.use(protectCustomer);

async function offer(params) {
  if (params.event !== "shubh-savsar-navratri-2026") throw new AppError("Event not found.", 404);
  const names = new Map([["basic","Basic"],["standard","Standard"],["premium","Premium"],["vip","VIP"]]);
  if (!names.has(params.pass)) throw new AppError("Pass not found.", 404);
  const selector = process.env.NAVRATRI_2026_EVENT_CODE
    ? { eventCode: process.env.NAVRATRI_2026_EVENT_CODE }
    : { title: "Shubh Savsar Navratri 2026" };
  const events = await Event.find({ ...selector, isDeleted: false, isActive: true, endDateTime: { $gt: new Date() } }).limit(2).lean();
  if (events.length !== 1) throw new AppError("This event is not available for booking.", 409);
  const event = events[0];
  const passes = await TicketType.find({ eventId: event._id, ticketName: names.get(params.pass), isDeleted: false }).limit(2).lean();
  if (passes.length !== 1 || !Number.isFinite(passes[0].amount) || passes[0].amount < 0) throw new AppError("This pass is not available for booking.", 409);
  const pass = passes[0];
  return { eventId: event._id, eventName: event.title, passId: pass._id, passName: pass.ticketName,
    pricePerPass: pass.amount, maxQuantity: Math.max(0, Math.min(10, pass.availableCount)), description: pass.description };
}
const path = "/:event/:pass";
router.get(path, asyncHandler(async (req, res) => res.json(await offer(req.params))));
router.post(path, rateLimit({ windowMs: 60000, limit: 10 }), asyncHandler(async (req, res) => {
  const { requestKey, customerName, whatsappNumber, quantity, quotedPrice } = req.body;
  if (typeof requestKey !== "string" || !/^[\da-f-]{36}$/i.test(requestKey) ||
      typeof customerName !== "string" || customerName.trim().length < 2 || customerName.length > 100 ||
      !/^\p{L}[\p{L}\p{M} .’'-]*$/u.test(customerName.trim()) ||
      typeof whatsappNumber !== "string" || !/^[6-9]\d{9}$/.test(whatsappNumber) ||
      !Number.isInteger(quantity) || quantity < 1 || quantity > 10) throw new AppError("Check your name, mobile number and quantity.", 400);
  const key = { customerId: req.customer._id, requestKey };
  const previous = await Request.findOne(key);
  if (previous) return res.json(previous);
  const current = await offer(req.params);
  if (quantity > current.maxQuantity || quotedPrice !== current.pricePerPass) throw new AppError("Availability or price changed. Review your pass again.", 409);
  let record;
  try {
    record = await Request.create({ ...key, ...current, quantity, customerName: customerName.trim(),
      whatsappNumber: "91" + whatsappNumber, totalAmount: current.pricePerPass * quantity, bookingReference: "SS-" + randomUUID() });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const existing = await Request.findOne(key);
    if (!existing) throw error;
    return res.json(existing);
  }
  if (req.customer.mobileVerified && String(req.customer.mobile || req.customer.mobileNumber || "").replace(/\D/g, "").slice(-10) === whatsappNumber) {
    sendTextMessage({ phone: record.whatsappNumber, message: "Booking request received: " + record.bookingReference + "\n" + current.eventName + " — " + current.passName + " × " + quantity + ". Pass delivery follows confirmation." })
      .catch(() => console.warn("Booking request WhatsApp notification unavailable", record.bookingReference));
  }
  res.status(201).json(record);
}));
module.exports = router;
