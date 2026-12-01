const jwt = require("jsonwebtoken");

const BookingTicket = require("../models/bookingTicket.model");
const Booking = require("../models/booking.model");
const Event = require("../models/event.model");
const AppError = require("../utils/AppError");
 // verfiy qr
const verifyQr = async ({ qrToken }) => {
  // ==========================
  // 1. Verify QR Token
  // ==========================
  let payload;

  try {
    payload = jwt.verify(qrToken, process.env.JWT_SECRET);
  } catch (error) {
    throw new AppError("Invalid or expired QR code.", 401);
  }

  // ==========================
  // 2. Find Ticket
  // ==========================
  const ticket = await BookingTicket.findOne({
    ticketNumber: payload.ticketNumber,
  })
    .populate({
      path: "bookingId",
      select:
        "bookingNumber name mobileNumber email quantity amount discount isDeleted",
    })
    .populate({
      path: "eventId",
      select:
        "title venueName address startDateTime endDateTime isActive",
    })
    .populate({
      path: "ticketTypeId",
      select: "ticketName amount",
    });

  if (!ticket) {
    throw new AppError("QR ticket not found.", 404);
  }

  // ==========================
  // 3. Booking Validation
  // ==========================
  if (!ticket.bookingId) {
    throw new AppError("Booking not found.", 404);
  }

  if (ticket.bookingId.isDeleted) {
    throw new AppError("This booking has been cancelled.", 400);
  }

  // ==========================
  // 4. Ticket Validation
  // ==========================
  if (ticket.status === "Cancelled") {
    throw new AppError("This ticket has been cancelled.", 400);
  }

  if (ticket.status === "Used") {
    throw new AppError("This ticket has already been used.", 400);
  }

  // ==========================
  // 5. Event Validation
  // ==========================
  if (!ticket.eventId) {
    throw new AppError("Event not found.", 404);
  }

  if (!ticket.eventId.isActive) {
    throw new AppError("This event is inactive.", 400);
  }

  if (new Date() > new Date(ticket.eventId.endDateTime)) {
    throw new AppError("This event has already ended.", 400);
  }

  // ==========================
  // 6. Return Response DTO
  // ==========================
  return {
    bookingId: ticket.bookingId._id,
    bookingNumber: ticket.bookingNumber,
    ticketId: ticket._id,
    ticketNumber: ticket.ticketNumber,
    status: ticket.status,
    isRegistered: ticket.isRegistered,
     qrToken: ticket.qrToken, 
    attendee: ticket.attendee,

    booking: {
      quantity: ticket.bookingId.quantity,
      amount: ticket.bookingId.amount,
      discount: ticket.bookingId.discount,
    },

    event: {
      id: ticket.eventId._id,
      title: ticket.eventId.title,
      venueName: ticket.eventId.venueName,
      address: ticket.eventId.address,
      startDateTime: ticket.eventId.startDateTime,
      endDateTime: ticket.eventId.endDateTime,
    },

    ticketType: {
      id: ticket.ticketTypeId._id,
      ticketName: ticket.ticketTypeId.ticketName,
      amount: ticket.ticketTypeId.amount,
    },
  };
};
// ================= CHECK-IN QR =================
const checkInQr = async ({ qrToken, scannedBy }) => {
  // 1. Verify JWT
  let payload;

  try {
    payload = jwt.verify(qrToken, process.env.JWT_SECRET);
  } catch (error) {
    throw new AppError("Invalid or expired QR code.", 401);
  }

  // 2. Find Ticket
  // The frontend now calls check-in automatically right after verify (no
  // "Allow Entry" click in between), so this response needs to be
  // self-sufficient — populated the same way verifyQr does — instead of
  // only returning the bare ticketId/status it used to. This does not
  // add any new validation; it only fetches the related documents needed
  // to build a complete response DTO.
  const ticket = await BookingTicket.findOne({
    ticketNumber: payload.ticketNumber,
  })
    .populate({
      path: "bookingId",
      select:
        "bookingNumber name mobileNumber email quantity amount discount isDeleted",
    })
    .populate({
      path: "eventId",
      select:
        "title venueName address startDateTime endDateTime isActive",
    })
    .populate({
      path: "ticketTypeId",
      select: "ticketName amount",
    });

  if (!ticket) {
    throw new AppError("Ticket not found.", 404);
  }

  // A deleted booking's tickets must never be let in, even if check-in is
  // called directly without going through verify first.
  if (ticket.bookingId && ticket.bookingId.isDeleted) {
    throw new AppError("This booking has been cancelled.", 400);
  }

  // 3. Status Validation (unchanged)
  if (ticket.status === "Used") {
    throw new AppError("This ticket has already been checked in.", 400);
  }

  if (ticket.status === "Cancelled") {
    throw new AppError("This ticket has been cancelled.", 400);
  }

  // 4. Update Ticket — atomically.
  // The status checks above and the write below used to be two separate
  // steps (find, then save), so two Checkers scanning the same QR at the
  // same moment could both pass the checks and both be let in, with the
  // second one overwriting scannedBy/scannedAt. The filter below makes
  // the database itself accept only the FIRST write: it only matches a
  // ticket that is still not Used / Cancelled, so the second scanner
  // gets the normal "already checked in" error.
  const checkedIn = await BookingTicket.findOneAndUpdate(
    { _id: ticket._id, status: { $nin: ["Used", "Cancelled"] } },
    { $set: { status: "Used", scannedAt: new Date(), scannedBy } },
    { new: true }
  );

  if (!checkedIn) {
    throw new AppError("This ticket has already been checked in.", 400);
  }

  ticket.status = checkedIn.status;
  ticket.scannedAt = checkedIn.scannedAt;
  ticket.scannedBy = checkedIn.scannedBy;

  // 5. Return Response DTO
  // Mirrors verifyQr's DTO shape below so the frontend gets the same
  // complete attendee/ticket/event/booking details — including
  // attendee.profileImage (already stored on BookingTicket, not
  // generated here) — straight from the automatic check-in call.
  return {
    bookingId: ticket.bookingId?._id ?? null,
    bookingNumber: ticket.bookingNumber,
    ticketId: ticket._id,
    ticketNumber: ticket.ticketNumber,
    status: ticket.status,
    isRegistered: ticket.isRegistered,
    scannedAt: ticket.scannedAt,
    attendee: ticket.attendee,

    booking: ticket.bookingId
      ? {
          quantity: ticket.bookingId.quantity,
          amount: ticket.bookingId.amount,
          discount: ticket.bookingId.discount,
        }
      : null,

    event: ticket.eventId
      ? {
          id: ticket.eventId._id,
          title: ticket.eventId.title,
          venueName: ticket.eventId.venueName,
          address: ticket.eventId.address,
          startDateTime: ticket.eventId.startDateTime,
          endDateTime: ticket.eventId.endDateTime,
        }
      : null,

    ticketType: ticket.ticketTypeId
      ? {
          id: ticket.ticketTypeId._id,
          ticketName: ticket.ticketTypeId.ticketName,
          amount: ticket.ticketTypeId.amount,
        }
      : null,
  };
};

// ================= FACE SCAN =================
// The phone makes a 128-number fingerprint of the live face and sends ONLY
// that. faceMatch searches the fingerprints of the photos people uploaded
// at registration (built by scripts/buildFaceData.js) and answers with the
// best match; nothing is checked in until faceCheckIn is called.
//
// Distances (smaller = more alike). Tunable from .env without a code change:
//   FACE_MATCH_THRESHOLD  a face closer than this counts as "matched"  (0.50)
//   FACE_AUTO_THRESHOLD   closer than this may be let in automatically (0.45)
//   FACE_AUTO_MARGIN      the best match must beat the next DIFFERENT
//                         person by at least this much to auto-enter  (0.04)
const FACE_SIZE = 128;
const FACE_MATCH_MAX = Number(process.env.FACE_MATCH_THRESHOLD) || 0.5;
const FACE_AUTO_MAX = Number(process.env.FACE_AUTO_THRESHOLD) || 0.45;
const FACE_AUTO_MARGIN = Number(process.env.FACE_AUTO_MARGIN) || 0.04;

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const istDayNumber = (date) =>
  Math.floor((new Date(date).getTime() + IST_OFFSET_MS) / 86400000);

const euclid = (a, b) => {
  let sum = 0;
  for (let i = 0; i < FACE_SIZE; i += 1) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
};

// Only what the gate screen needs - never the fingerprint.
const toFaceAttendee = (attendee = {}) => ({
  name: attendee.name || "",
  mobileNumber: attendee.mobileNumber || "",
  profileImage: attendee.profileImage || "",
});

// Same rule as verifyQr: the event must be active and not finished.
const getRunningEventIds = async () => {
  const events = await Event.find({
    isActive: true,
    isDeleted: { $ne: true },
    endDateTime: { $gte: new Date() },
  })
    .select("_id")
    .lean();
  return events.map((e) => e._id);
};

const samePerson = (a, b) =>
  (a.attendee?.profileImage && a.attendee.profileImage === b.attendee?.profileImage) ||
  (a.attendee?.mobileNumber && a.attendee.mobileNumber === b.attendee?.mobileNumber);

const faceMatch = async ({ descriptor }) => {
  if (
    !Array.isArray(descriptor) ||
    descriptor.length !== FACE_SIZE ||
    descriptor.some((v) => !Number.isFinite(v))
  ) {
    throw new AppError("Invalid face data.", 400);
  }

  const eventIds = await getRunningEventIds();
  if (!eventIds.length) {
    return { matched: false, reason: "no_active_event" };
  }

  const deletedBookingIds = await Booking.find({
    eventId: { $in: eventIds },
    isDeleted: true,
  }).distinct("_id");

  const tickets = await BookingTicket.find({
    eventId: { $in: eventIds },
    status: { $in: ["Active", "Used"] },
    ...(deletedBookingIds.length ? { bookingId: { $nin: deletedBookingIds } } : {}),
    "attendee.faceDescriptor.0": { $exists: true },
  })
    .select("+attendee.faceDescriptor +attendee.faceSourceImage")
    .lean();

  const scored = [];
  tickets.forEach((t) => {
    const d = t.attendee?.faceDescriptor;
    if (!d || d.length !== FACE_SIZE) return;
    // Photo was replaced after the fingerprint was made -> do not trust it.
    if (!t.attendee.faceSourceImage || t.attendee.faceSourceImage !== t.attendee.profileImage) {
      return;
    }
    scored.push({ t, dist: euclid(descriptor, d) });
  });

  if (!scored.length) {
    return { matched: false, reason: "no_faces_enrolled" };
  }

  scored.sort((a, b) => a.dist - b.dist);
  const best = scored[0];

  if (best.dist > FACE_MATCH_MAX) {
    return { matched: false, reason: "no_match" };
  }

  // The same person can hold several tickets (one per night). Among THEIR
  // tickets prefer one that is not used yet, and the one for today.
  const today = istDayNumber(Date.now());
  const rank = (s) => {
    if (s.t.status === "Used") return 1000;
    if (!s.t.passDate) return 10;
    return Math.abs(istDayNumber(s.t.passDate) - today);
  };
  const mine = scored
    .filter((s) => s.dist <= FACE_MATCH_MAX && samePerson(s.t, best.t))
    .sort((a, b) => rank(a) - rank(b) || a.dist - b.dist);
  const pick = mine[0];

  // A DIFFERENT person who looks almost as alike -> never auto-enter.
  const other = scored.find((s) => !samePerson(s.t, best.t));
  const ambiguous = Boolean(other) && other.dist - best.dist < FACE_AUTO_MARGIN;

  return {
    matched: true,
    ticketId: pick.t._id,
    ticketNumber: pick.t.ticketNumber,
    bookingNumber: pick.t.bookingNumber,
    attendee: toFaceAttendee(pick.t.attendee),
    alreadyEntered: pick.t.status === "Used",
    scannedAt: pick.t.scannedAt || null,
    distance: Math.round(best.dist * 1000) / 1000,
    autoEntry: best.dist <= FACE_AUTO_MAX && !ambiguous,
  };
};

const faceCheckIn = async ({ ticketId, scannedBy }) => {
  const ticket = await BookingTicket.findById(ticketId)
    .populate({ path: "bookingId", select: "isDeleted" })
    .populate({
      path: "eventId",
      select: "title venueName address startDateTime endDateTime isActive",
    })
    .populate({ path: "ticketTypeId", select: "ticketName amount" });

  if (!ticket) {
    throw new AppError("Ticket not found.", 404);
  }
  if (!ticket.bookingId) {
    throw new AppError("Booking not found.", 404);
  }
  if (ticket.bookingId.isDeleted) {
    throw new AppError("This ticket belongs to a cancelled booking.", 400);
  }
  if (ticket.status === "Used") {
    throw new AppError("This ticket has already been checked in.", 400);
  }
  if (ticket.status === "Cancelled") {
    throw new AppError("This ticket has been cancelled.", 400);
  }
  if (!ticket.eventId || !ticket.eventId.isActive) {
    throw new AppError("This event is inactive.", 400);
  }
  if (new Date() > new Date(ticket.eventId.endDateTime)) {
    throw new AppError("This event has already ended.", 400);
  }

  // Atomic, exactly like checkInQr: only the FIRST of two simultaneous
  // scans can win.
  const checkedIn = await BookingTicket.findOneAndUpdate(
    { _id: ticket._id, status: { $nin: ["Used", "Cancelled"] } },
    { $set: { status: "Used", scannedAt: new Date(), scannedBy } },
    { new: true }
  );

  if (!checkedIn) {
    throw new AppError("This ticket has already been checked in.", 400);
  }

  return {
    ticketId: ticket._id,
    ticketNumber: ticket.ticketNumber,
    bookingNumber: ticket.bookingNumber,
    status: checkedIn.status,
    scannedAt: checkedIn.scannedAt,
    attendee: toFaceAttendee(ticket.attendee),
    event: {
      id: ticket.eventId._id,
      title: ticket.eventId.title,
    },
    ticketType: ticket.ticketTypeId
      ? { id: ticket.ticketTypeId._id, ticketName: ticket.ticketTypeId.ticketName }
      : null,
  };
};

module.exports = {
  verifyQr,
  checkInQr,
  faceMatch,
  faceCheckIn,
};