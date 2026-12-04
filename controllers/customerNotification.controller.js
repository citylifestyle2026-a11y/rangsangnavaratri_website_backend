const mongoose = require("mongoose");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const Customer = require("../models/customer.model");
const CustomerNotification = require("../models/customerNotification.model");
const customerNotificationService = require("../services/customerNotification.service");

const customerFilter = (customer) => ({
  $or: [{ customerId: customer._id }, { recipientMobile: customer.mobile }],
});

const listNotifications = asyncHandler(async (req, res) => {
  await customerNotificationService.backfillBookingNotifications(req.customer);
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const filter = customerFilter(req.customer);
  if (req.query.status === "unread") filter.readAt = null;
  if (req.query.status === "read") filter.readAt = { $ne: null };
  if (
    req.query.type &&
    ["ticket-booking", "ticket-transfer", "ticket-cancel", "event-update", "coupon", "update"].includes(req.query.type)
  ) {
    filter.type = req.query.type;
  }

  const [notifications, total, unreadCount] = await Promise.all([
    CustomerNotification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select("type title message couponCode metadata readAt createdAt"),
    CustomerNotification.countDocuments(filter),
    CustomerNotification.countDocuments({ ...customerFilter(req.customer), readAt: null }),
  ]);

  res.json({
    success: true,
    notifications,
    unreadCount,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

const markRead = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.notificationId)) throw new AppError("Notification not found", 404);
  const notification = await CustomerNotification.findOneAndUpdate(
    { _id: req.params.notificationId, ...customerFilter(req.customer) },
    { $set: { readAt: new Date(), customerId: req.customer._id } },
    { new: true }
  ).select("type title message couponCode metadata readAt createdAt");

  if (!notification) throw new AppError("Notification not found", 404);
  res.json({ success: true, notification });
});

const markAllRead = asyncHandler(async (req, res) => {
  const result = await CustomerNotification.updateMany(
    { ...customerFilter(req.customer), readAt: null },
    { $set: { readAt: new Date(), customerId: req.customer._id } }
  );
  res.json({ success: true, modifiedCount: result.modifiedCount });
});

const listRecipients = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const search = String(req.query.search || "").trim();
  const filter = { status: "active" };
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [{ name: regex }, { mobile: regex }, { email: regex }];
  }

  const [customers, total] = await Promise.all([
    Customer.find(filter).select("name mobile email").sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Customer.countDocuments(filter),
  ]);

  res.json({
    success: true,
    customers,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

const publishNotification = asyncHandler(async (req, res) => {
  const customerIds = [...new Set(req.body.customerIds)];
  if (!customerIds.every(mongoose.isValidObjectId)) throw new AppError("Invalid customer selection", 400);

  const recipients = await Customer.find({ _id: { $in: customerIds }, status: "active" })
    .select("_id mobile")
    .lean();
  if (recipients.length !== customerIds.length) {
    throw new AppError("One or more selected customers are unavailable", 400);
  }

  const type = req.body.type;
  const couponCode = type === "coupon" ? String(req.body.couponCode || "").trim().toUpperCase() : "";
  const docs = recipients.map((customer) => ({
    customerId: customer._id,
    recipientMobile: customer.mobile,
    type,
    title: req.body.title.trim(),
    message: req.body.message.trim(),
    couponCode,
  }));
  const created = await CustomerNotification.insertMany(docs);
  res.status(201).json({ success: true, message: "Notification sent", sentCount: created.length });
});

module.exports = { listNotifications, markRead, markAllRead, listRecipients, publishNotification };
