const Customer = require("../models/customer.model");
const CustomerNotification = require("../models/customerNotification.model");
const Booking = require("../models/booking.model");
const {
  getMobileNumberVariants,
  toLocalMobileNumber,
} = require("../utils/normalizeMobileNumber");

const createForMobile = async ({ mobile, type, title, message, metadata = {} }) => {
  const recipientMobile = toLocalMobileNumber(mobile);
  if (!recipientMobile) return null;

  const customer = await Customer.findOne({ mobile: recipientMobile }).select("_id");
  if (type === "ticket-booking" && metadata.bookingId) {
    return CustomerNotification.findOneAndUpdate(
      { recipientMobile, type, "metadata.bookingId": metadata.bookingId },
      {
        $setOnInsert: {
          customerId: customer?._id || null,
          recipientMobile,
          type,
          title,
          message,
          metadata,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  return CustomerNotification.create({
    customerId: customer?._id || null,
    recipientMobile,
    type,
    title,
    message,
    metadata,
  });
};

const createForCustomer = async (customer, { type, title, message, metadata = {} }) =>
  CustomerNotification.create({
    customerId: customer._id,
    recipientMobile: customer.mobile,
    type,
    title,
    message,
    metadata,
  });

const notifyBookingCreated = async ({ booking, event, tickets }) =>
  createForMobile({
    mobile: booking.mobileNumber,
    type: "ticket-booking",
    title: "Ticket booking confirmed",
    message: `${tickets.length} ticket${tickets.length === 1 ? "" : "s"} booked for ${event.title}. Booking: ${booking.bookingNumber}.`,
    metadata: { bookingId: booking._id, eventId: event._id },
  });

const backfillBookingNotifications = async (customer) => {
  const bookings = await Booking.find({
    isDeleted: { $ne: true },
    $or: [
      { customerId: customer._id },
      { mobileNumber: { $in: getMobileNumberVariants(customer.mobile) } },
    ],
  })
    .select("bookingNumber quantity mobileNumber eventId")
    .populate("eventId", "title")
    .lean();

  await Promise.all(
    bookings.map((booking) =>
      createForMobile({
        mobile: customer.mobile,
        type: "ticket-booking",
        title: "Ticket booking confirmed",
        message: `${booking.quantity} ticket${booking.quantity === 1 ? "" : "s"} booked for ${booking.eventId?.title || "your event"}. Booking: ${booking.bookingNumber}.`,
        metadata: { bookingId: booking._id, eventId: booking.eventId?._id },
      })
    )
  );
};

const notifyEventCustomers = async ({ eventId, eventTitle }) => {
  const BookingTicket = require("../models/bookingTicket.model");
  const tickets = await BookingTicket.find({ eventId, status: "Active" })
    .select("ownerMobile bookingId")
    .populate("bookingId", "mobileNumber")
    .lean();
  const mobiles = new Set(
    tickets
      .map((ticket) => ticket.ownerMobile || ticket.bookingId?.mobileNumber)
      .map(toLocalMobileNumber)
      .filter(Boolean)
  );

  await Promise.all(
    Array.from(mobiles, (mobile) =>
      createForMobile({
        mobile,
        type: "event-update",
        title: "Event details updated",
        message: `There is a new update for ${eventTitle}. Check the event details before attending.`,
        metadata: { eventId },
      })
    )
  );
};

module.exports = {
  createForMobile,
  createForCustomer,
  notifyBookingCreated,
  backfillBookingNotifications,
  notifyEventCustomers,
};
