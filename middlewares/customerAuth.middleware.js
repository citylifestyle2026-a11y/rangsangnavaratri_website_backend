const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const Customer = require("../models/customer.model");

const protectCustomer = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    throw new AppError("Not authorized, no token provided", 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(header.split(" ")[1], process.env.JWT_SECRET);
  } catch (error) {
    throw new AppError("Not authorized, invalid or expired token", 401);
  }

  if (
    decoded.role !== "customer" ||
    decoded.id !== null ||
    !mongoose.isValidObjectId(decoded.customerId)
  ) {
    throw new AppError("Not authorized for customer APIs", 401);
  }

  const customer = await Customer.findById(decoded.customerId);
  if (!customer) throw new AppError("Customer no longer exists", 401);
  if (customer.status !== "active") throw new AppError("Account is inactive", 403);

  req.customer = customer;
  next();
});

const requireVerifiedCustomerMobile = (req, res, next) => {
  if (req.customer?.mobileVerified !== true) {
    return next(new AppError("Please verify your mobile number", 403));
  }
  return next();
};

module.exports = { protectCustomer, requireVerifiedCustomerMobile };
