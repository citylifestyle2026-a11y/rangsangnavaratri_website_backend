const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const Customer = require("../models/customer.model");
const AppError = require("../utils/AppError");
const sendCustomerMobileVerificationOtp = require("./customerMobileVerificationSender.service");

const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const OTP_FIELDS =
  "+mobileVerificationOtpHash +mobileVerificationOtpExpiresAt " +
  "+mobileVerificationOtpAttempts +mobileVerificationOtpResendAt";

const getCustomerWithOtp = async (customerId) => {
  const customer = await Customer.findById(customerId).select(OTP_FIELDS);
  if (!customer) throw new AppError("Customer no longer exists", 404);
  return customer;
};

const clearOtp = async (customerId, otpHash, attempts = 0) =>
  Customer.updateOne(
    { _id: customerId, mobileVerificationOtpHash: otpHash },
    {
      $set: {
        mobileVerificationOtpHash: null,
        mobileVerificationOtpExpiresAt: null,
        mobileVerificationOtpAttempts: attempts,
      },
    }
  );

const throwOtpStateError = async (customerId) => {
  const latest = await getCustomerWithOtp(customerId);
  if (latest.mobileVerified) {
    throw new AppError("Mobile number is already verified", 409);
  }
  if ((latest.mobileVerificationOtpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
    throw new AppError("Too many incorrect verification attempts. Request a new code.", 429);
  }
  if (!latest.mobileVerificationOtpHash || !latest.mobileVerificationOtpExpiresAt) {
    throw new AppError("Request a new verification code", 400);
  }
  if (latest.mobileVerificationOtpExpiresAt <= new Date()) {
    await clearOtp(customerId, latest.mobileVerificationOtpHash);
    throw new AppError("Verification code expired. Request a new code.", 400);
  }
  throw new AppError("Verification code changed. Request the latest code.", 400);
};

const sendOtp = async (customerId) => {
  const current = await getCustomerWithOtp(customerId);
  if (current.mobileVerified) throw new AppError("Mobile number is already verified", 409);

  const now = new Date();
  if (current.mobileVerificationOtpResendAt > now) {
    throw new AppError("Please wait before requesting another verification code", 429);
  }

  const otp = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  const otpHash = await bcrypt.hash(otp, 12);
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);
  const resendAvailableAt = new Date(now.getTime() + OTP_RESEND_COOLDOWN_MS);
  const updated = await Customer.findOneAndUpdate(
    {
      _id: customerId,
      mobile: current.mobile,
      mobileVerified: { $ne: true },
      $or: [
        { mobileVerificationOtpResendAt: null },
        { mobileVerificationOtpResendAt: { $lte: now } },
        { mobileVerificationOtpResendAt: { $exists: false } },
      ],
    },
    {
      $set: {
        mobileVerificationOtpHash: otpHash,
        mobileVerificationOtpExpiresAt: expiresAt,
        mobileVerificationOtpAttempts: 0,
        mobileVerificationOtpResendAt: resendAvailableAt,
      },
    },
    { new: true }
  );

  if (!updated) {
    const latest = await getCustomerWithOtp(customerId);
    if (latest.mobileVerified) throw new AppError("Mobile number is already verified", 409);
    if (latest.mobileVerificationOtpResendAt > new Date()) {
      throw new AppError("Please wait before requesting another verification code", 429);
    }
    throw new AppError("Mobile number changed. Please try again.", 409);
  }

  try {
    await sendCustomerMobileVerificationOtp({ phone: updated.mobile, otp });
  } catch (error) {
    await clearOtp(customerId, otpHash);
    throw new AppError(
      "Unable to send the verification code right now. Please try again later.",
      error.statusCode >= 500 ? error.statusCode : 502
    );
  }

  return {
    message: "Verification code sent",
    data: { expiresAt, resendAvailableAt },
  };
};

const verifyOtp = async (customerId, otp) => {
  const customer = await getCustomerWithOtp(customerId);
  if (customer.mobileVerified) {
    return { message: "Mobile number is already verified", data: { mobileVerified: true } };
  }
  if (!customer.mobileVerificationOtpHash || !customer.mobileVerificationOtpExpiresAt) {
    throw new AppError("Request a verification code first", 400);
  }
  if (customer.mobileVerificationOtpExpiresAt <= new Date()) {
    await clearOtp(customerId, customer.mobileVerificationOtpHash);
    throw new AppError("Verification code expired. Request a new code.", 400);
  }
  if ((customer.mobileVerificationOtpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
    throw new AppError("Too many incorrect verification attempts. Request a new code.", 429);
  }

  const matches = await bcrypt.compare(otp, customer.mobileVerificationOtpHash);
  if (!matches) {
    const attempts = customer.mobileVerificationOtpAttempts || 0;
    const nextAttempts = attempts + 1;
    const update = {
      $inc: { mobileVerificationOtpAttempts: 1 },
    };
    if (nextAttempts >= MAX_OTP_ATTEMPTS) {
      update.$set = {
        mobileVerificationOtpHash: null,
        mobileVerificationOtpExpiresAt: null,
      };
    }
    const result = await Customer.updateOne(
      {
        _id: customerId,
        mobileVerified: { $ne: true },
        mobileVerificationOtpHash: customer.mobileVerificationOtpHash,
        mobileVerificationOtpExpiresAt: { $gt: new Date() },
        mobileVerificationOtpAttempts: { $lt: MAX_OTP_ATTEMPTS },
      },
      update
    );
    if (!result.matchedCount) return throwOtpStateError(customerId);
    if (nextAttempts >= MAX_OTP_ATTEMPTS) {
      throw new AppError("Too many incorrect verification attempts. Request a new code.", 429);
    }
    throw new AppError("Invalid verification code", 400);
  }

  const verified = await Customer.findOneAndUpdate(
    {
      _id: customerId,
      mobileVerified: { $ne: true },
      mobileVerificationOtpHash: customer.mobileVerificationOtpHash,
      mobileVerificationOtpExpiresAt: { $gt: new Date() },
      mobileVerificationOtpAttempts: { $lt: MAX_OTP_ATTEMPTS },
    },
    {
      $set: {
        mobileVerified: true,
        mobileVerificationOtpHash: null,
        mobileVerificationOtpExpiresAt: null,
        mobileVerificationOtpAttempts: 0,
        mobileVerificationOtpResendAt: null,
      },
    },
    { new: true }
  );

  if (!verified) return throwOtpStateError(customerId);
  return { message: "Mobile number verified successfully", data: { mobileVerified: true } };
};

module.exports = { sendOtp, verifyOtp };
