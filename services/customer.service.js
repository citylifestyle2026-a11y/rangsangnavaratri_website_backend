const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const Customer = require("../models/customer.model");
const Booking = require("../models/booking.model");
const BookingTicket = require("../models/bookingTicket.model");
const generateCustomerToken = require("../utils/generateCustomerToken");
const generateRegistrationToken = require("../utils/generateRegistrationToken");
const { toLocalMobileNumber, getMobileNumberVariants } = require("../utils/normalizeMobileNumber");
const AppError = require("../utils/AppError");
const customerNotificationService = require("./customerNotification.service");
const uploadImage = require("../utils/localUpload.util");
const deleteImage = require("../utils/deleteLocalFile");
const { PUBLIC_BASE_URL } = require("../config/uploadPaths");

const safeCustomer = (customer) => ({
  _id: customer._id,
  name: customer.name,
  mobile: customer.mobile,
  mobileVerified: customer.mobileVerified === true,
  email: customer.email || "",
  profileImage: customer.profileImage || "",
  status: customer.status,
  createdAt: customer.createdAt,
  updatedAt: customer.updatedAt,
});

const profileCustomer = (customer) => ({
  id: customer._id.toString(),
  name: customer.name,
  mobile: customer.mobile,
  mobileVerified: customer.mobileVerified === true,
  email: customer.email || "",
  profileImage: customer.profileImage || "",
  createdAt: customer.createdAt,
});

const existingProfileImageId = (customer) => {
  if (customer.profileImagePublicId) return customer.profileImagePublicId;
  if (!customer.profileImage) return "";

  try {
    const imageUrl = new URL(customer.profileImage);
    const apiUrl = new URL(PUBLIC_BASE_URL);
    const uploadPrefix = "/uploads/";
    if (imageUrl.origin !== apiUrl.origin || !imageUrl.pathname.startsWith(uploadPrefix)) return "";

    const relativePath = decodeURIComponent(imageUrl.pathname.slice(uploadPrefix.length));
    if (!relativePath || relativePath.split("/").some((part) => part === ".." || !part)) return "";
    return relativePath;
  } catch (error) {
    console.warn("Unable to resolve a stored customer profile photo for cleanup:", error.message);
    return "";
  }
};

const signup = async (data) => {
  const name = data.name.trim();
  const mobile = toLocalMobileNumber(data.mobile);
  const email = data.email ? String(data.email).trim().toLowerCase() : "";
  if (!mobile) throw new AppError("Mobile number must be exactly 10 digits starting with 6-9", 400);
  if (!email) throw new AppError("Email is required", 400);

  if (await Customer.findOne({ mobile })) throw new AppError("Mobile number already registered", 409);
  if (await Customer.findOne({ email })) throw new AppError("Email already registered", 409);

  const password = await bcrypt.hash(data.password, 12);
  const customer = await Customer.create({ name, mobile, email, password });
  return { token: generateCustomerToken(customer._id), customer: safeCustomer(customer) };
};

const login = async (data) => {
  const identifier = (data.mobile || data.email || data.identifier || "").trim();
  const isMobile = /^\d+$/.test(identifier);
  const mobile = isMobile ? toLocalMobileNumber(identifier) : null;
  const email = isMobile ? "" : identifier.toLowerCase();
  const customer = await Customer.findOne(mobile ? { mobile } : { email }).select("+password");
  if (!customer || !(await bcrypt.compare(data.password, customer.password))) {
    throw new AppError("Invalid email/mobile or password", 401);
  }
  if (customer.status !== "active") throw new AppError("Account is inactive", 403);
  return { token: generateCustomerToken(customer._id), customer: safeCustomer(customer) };
};

const updateProfile = async (customer, data, file) => {
  const name = String(data.name || "").trim();
  const email = String(data.email || "").trim().toLowerCase();
  const removeImage = data.removeImage === true || data.removeImage === "true";
  if (removeImage && file) throw new AppError("Choose a new photo or remove the current photo, not both", 400);

  if (await Customer.findOne({ email, _id: { $ne: customer._id } })) {
    throw new AppError("Email already registered", 409);
  }

  const previousImageId = existingProfileImageId(customer);
  const uploadedImage = file ? await uploadImage(file, "event-management/customer") : null;
  customer.name = name;
  customer.email = email;
  if (uploadedImage) {
    customer.profileImage = uploadedImage.url;
    customer.profileImagePublicId = uploadedImage.public_id;
  } else if (removeImage) {
    customer.profileImage = "";
    customer.profileImagePublicId = "";
  }

  try {
    await customer.save();
  } catch (error) {
    if (uploadedImage?.public_id) await deleteImage(uploadedImage.public_id);
    if (error.code === 11000 && (error.keyPattern?.email || error.keyValue?.email)) {
      throw new AppError("Email already registered", 409);
    }
    throw error;
  }

  if ((uploadedImage || removeImage) && previousImageId && previousImageId !== customer.profileImagePublicId) {
    await deleteImage(previousImageId);
  }
  return profileCustomer(customer);
};

const changePassword = async (customerId, data) => {
  const customer = await Customer.findById(customerId).select("+password");
  if (!customer) throw new AppError("Customer no longer exists", 404);
  if (!(await bcrypt.compare(data.currentPassword, customer.password))) {
    throw new AppError("Current password is incorrect", 400);
  }
  if (await bcrypt.compare(data.newPassword, customer.password)) {
    throw new AppError("New password must be different from current password", 400);
  }
  if (data.newPassword !== data.confirmPassword) {
    throw new AppError("New password and confirm password do not match", 400);
  }

  customer.password = await bcrypt.hash(data.newPassword, 12);
  await customer.save();
  return { message: "Password updated successfully" };
};

// TODO: Mobile-number matching is not OTP-verified. Anyone who signs up
// with another person's mobile may see that person's tickets. OTP/customer
// verification can be added here later without changing callers.
const getOwnedTicketsAndBookings = async (customer) => {
  const ownerMobile = customer.mobile;
  const mobileVariants = getMobileNumberVariants(ownerMobile);

  const bookingRows = await Booking.find({
    $or: [
      { customerId: customer._id },
      { mobileNumber: { $in: mobileVariants } },
    ],
  }).select("_id");

  const bookingIds = bookingRows.map((booking) => booking._id);
  const ownership = [{ ownerMobile }];

  // Include legacy tickets whose ownerMobile is missing (Mongoose default
  // may not exist on old documents) as well as explicitly empty values.
  if (bookingIds.length) {
    ownership.push({
      ownerMobile: "",
      bookingId: { $in: bookingIds },
    });
    ownership.push({
      ownerMobile: { $exists: false },
      bookingId: { $in: bookingIds },
    });
  }
  return { ownership, bookingIds };
};

const findOwnedTicket = async (ticketId, customer) => {
  if (!mongoose.isValidObjectId(ticketId)) throw new AppError("Ticket not found", 404);
  const { ownership } = await getOwnedTicketsAndBookings(customer);
  const ticket = await BookingTicket.findOne({ _id: ticketId, $or: ownership })
    .populate("eventId", "title startDateTime endDateTime venueName")
    .populate("ticketTypeId", "ticketName");
  if (!ticket) throw new AppError("Ticket not found", 404);
  return ticket;
};

const listTickets = async (customer, query) => {
  const { ownership } = await getOwnedTicketsAndBookings(customer);
  const filter = { $and: [{ $or: ownership }] };
  if (query.status && ["Active", "Used", "Cancelled", "Expired"].includes(query.status)) {
    filter.status = query.status;
  }

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
  const total = await BookingTicket.countDocuments(filter);
  const tickets = await BookingTicket.find(filter)
    .populate("eventId", "title startDateTime endDateTime venueName")
    .populate("ticketTypeId", "ticketName")
    .populate("bookingId", "bookingNumber amount")
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  const data = tickets.map((ticket) => ({
    _id: ticket._id,
    eventName: ticket.eventId?.title || "",
    eventDate: ticket.eventId?.startDateTime || null,
    eventVenue: ticket.eventId?.venueName || "",
    ticketTypeName: ticket.ticketTypeId?.ticketName || "",
    ticketNumber: ticket.ticketNumber,
    bookingNumber: ticket.bookingNumber,
    passDate: ticket.passDate,
    status: ticket.status,
    qrImage: ticket.qrImage || "",
    ticketPdfUrl: ticket.ticketPdfUrl || "",
    amount: ticket.bookingId?.amount,
    isRegistered: ticket.isRegistered,
    attendeeName: ticket.attendee?.name || "",
  }));

  return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

const transferTicket = async (ticketId, customer, data) => {
  await findOwnedTicket(ticketId, customer);
  const current = await BookingTicket.findById(ticketId).populate("eventId", "title startDateTime endDateTime status");
  if (current.status !== "Active") throw new AppError("Only Active tickets can be transferred", 400);
  const now = new Date();
  if (!current.passDate || new Date(current.passDate) < new Date(now.toDateString())) {
    throw new AppError("This ticket has already passed and cannot be transferred", 400);
  }
  if (current.eventId && new Date(current.eventId.endDateTime) < now) {
    throw new AppError("This event has ended and cannot be transferred", 400);
  }
  if (current.eventId?.status === "Expired") {
    throw new AppError("This event has expired and cannot be transferred", 400);
  }
  if (current.scannedAt) throw new AppError("A used ticket cannot be transferred", 400);

  const recipientMobile = toLocalMobileNumber(data.mobileNumber);
  if (!recipientMobile) throw new AppError("Invalid recipient mobile number", 400);
  if (recipientMobile === customer.mobile) throw new AppError("Recipient mobile must differ from your mobile", 400);

  const { ownership } = await getOwnedTicketsAndBookings(customer);
  const updated = await BookingTicket.findOneAndUpdate(
    { _id: ticketId, status: "Active", scannedAt: null, $or: ownership },
    {
      $set: {
        ownerMobile: recipientMobile,
        isRegistered: false,
        registrationToken: generateRegistrationToken(ticketId),
        attendee: {
          name: data.name.trim(),
          mobileNumber: recipientMobile,
          email: data.email ? String(data.email).trim().toLowerCase() : "",
          profileImage: "",
          profileImagePublicId: "",
          registeredAt: null,
          faceDescriptor: undefined,
          faceSourceImage: "",
        },
      },
      $push: {
        transferHistory: {
          fromMobile: customer.mobile,
          toName: data.name.trim(),
          toMobile: recipientMobile,
          toEmail: data.email ? String(data.email).trim().toLowerCase() : "",
          transferredAt: now,
        },
      },
    },
    { new: true }
  );
  if (!updated) throw new AppError("Ticket is no longer available for transfer", 404);
  try {
    const eventTitle = current.eventId?.title || "your event";
    await Promise.all([
      customerNotificationService.createForCustomer(customer, {
        type: "ticket-transfer",
        title: "Ticket transferred",
        message: `Ticket ${updated.ticketNumber} for ${eventTitle} was transferred to another person.`,
        metadata: { ticketId: updated._id, eventId: current.eventId?._id },
      }),
      customerNotificationService.createForMobile({
        mobile: recipientMobile,
        type: "ticket-transfer",
        title: "Ticket transferred to you",
        message: `${customer.name} transferred ticket ${updated.ticketNumber} for ${eventTitle} to you.`,
        metadata: { ticketId: updated._id, eventId: current.eventId?._id },
      }),
    ]);
  } catch (notificationError) {
    console.error(`Customer ticket transfer notification failed for ticket ${ticketId}:`, notificationError);
  }
  return { message: "Ticket transferred successfully", ticketId: updated._id };
};

const cancelTicket = async (ticketId, customer) => {
  const ticket = await findOwnedTicket(ticketId, customer);
  if (ticket.status === "Cancelled") return { message: "Ticket is already cancelled", ticketId };
  if (ticket.status !== "Active") throw new AppError("Only Active tickets can be cancelled", 400);
  if (ticket.scannedAt) throw new AppError("A used ticket cannot be cancelled", 400);
  if (ticket.passDate && new Date(ticket.passDate) < new Date(new Date().toDateString())) {
    throw new AppError("A past ticket cannot be cancelled", 400);
  }
  if (ticket.eventId && new Date(ticket.eventId.startDateTime) <= new Date()) {
    throw new AppError("A ticket for a started event cannot be cancelled", 400);
  }
  if (ticket.eventId && new Date(ticket.eventId.endDateTime) < new Date()) {
    throw new AppError("A ticket for an ended event cannot be cancelled", 400);
  }

  const { ownership } = await getOwnedTicketsAndBookings(customer);
  const cancelled = await BookingTicket.findOneAndUpdate(
    { _id: ticketId, status: "Active", scannedAt: null, $or: ownership },
    { $set: { status: "Cancelled", cancelledAt: new Date(), cancelledBy: "customer" } },
    { new: true }
  );
  if (!cancelled) throw new AppError("Ticket is no longer available for cancellation", 404);

  const remaining = await BookingTicket.countDocuments({ bookingId: cancelled.bookingId, status: { $ne: "Cancelled" } });
  if (remaining === 0) {
    await Booking.updateOne({ _id: cancelled.bookingId }, { $set: { bookingStatus: "Cancelled" } });
  }
  try {
    await customerNotificationService.createForCustomer(customer, {
      type: "ticket-cancel",
      title: "Ticket cancelled",
      message: `Ticket ${cancelled.ticketNumber} for ${ticket.eventId?.title || "your event"} was cancelled.`,
      metadata: { ticketId: cancelled._id, eventId: ticket.eventId?._id },
    });
  } catch (notificationError) {
    console.error(`Customer ticket cancellation notification failed for ticket ${ticketId}:`, notificationError);
  }
  return { message: "Ticket cancelled successfully", ticketId: cancelled._id };
};

module.exports = {
  signup,
  login,
  updateProfile,
  changePassword,
  listTickets,
  transferTicket,
  cancelTicket,
  safeCustomer,
  profileCustomer,
};
