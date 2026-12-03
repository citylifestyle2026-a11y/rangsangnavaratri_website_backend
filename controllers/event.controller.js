const bcrypt = require("bcrypt");
const eventService = require("../services/event.service");
const Admin = require("../models/admin.model");
const User = require("../models/staff.model");
//create event
exports.createEvent = async (req, res, next) => {
  try {
    // Creator always comes from the authenticated admin (via `protect`),
    // never from the request body.
    const event = await eventService.createEvent(req.body, req.file, req.user.id);

    return res.status(201).json({
      success: true,
      message: "Event created successfully.",
      data: event,
    });
  } catch (error) {
    next(error);
  }
};
// get by id
exports.getEventById = async (req, res, next) => {
  try {
    const event = await eventService.getEventById(req.params.id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Event fetched successfully",
      data: event,
    });
  } catch (error) {
    next(error);
  }
};
// Get All Events
exports.getAllEvents = async (req, res, next) => {
  try {
    const result = await eventService.getAllEvents(req.query);

    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
// Update Event
exports.updateEvent = async (req, res, next) => {
  try {
    const event = await eventService.updateEvent(
      req.params.id,
      req.body,
      req.file
    );

    return res.status(200).json({
      success: true,
      message: "Event updated successfully.",
      data: event,
    });
  } catch (error) {
    next(error);
  }
};
// Delete Event
// ================= SECURE MANUAL EVENT DELETE =================
// Flow: Confirmation (frontend) -> current account email + password
// (this request) -> Verify -> Delete. Credentials are checked against the
// account attached to the current token (req.user, set by `protect`) —
// never against whichever account merely matches the submitted email.
// On any verification failure
// this returns before eventService.deleteEvent is ever called, so the
// event, its Bookings, and BookingTickets are left completely untouched
// (no partial deletion). The delete transaction itself in
// eventService.deleteEvent is unchanged.
exports.deleteEvent = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const Account = req.user.role === "admin" ? Admin : User;
    const account = await Account.findById(req.user.id).select("+password");

    if (!account) {
      return res.status(401).json({
        success: false,
        message: "Account not found.",
      });
    }

    if (
      req.user.role === "admin" &&
      (
        typeof email !== "string" ||
        typeof account.email !== "string" ||
        email.trim().toLowerCase() !== account.email.toLowerCase()
      )
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid account email or password.",
      });
    }

    if (
      req.user.role !== "admin" &&
      typeof email === "string" &&
      email.trim() &&
      typeof account.email === "string" &&
      email.trim().toLowerCase() !== account.email.toLowerCase()
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid account email or password.",
      });
    }

    const isPasswordMatch = await bcrypt.compare(password, account.password);

    if (!isPasswordMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid account email or password.",
      });
    }

    // Credentials verified — proceed with the existing, unmodified
    // delete transaction (Event + Booking + BookingTicket cascade).
    const result = await eventService.deleteEvent(req.params.id, req.user.id);

    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
// Change Event Status
exports.changeEventStatus = async (req, res, next) => {
  try {
    const result = await eventService.changeEventStatus(req.params.id);

    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};