const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const Customer = require("../models/customer.model");
const AppError = require("../utils/AppError");
const { sendPasswordResetOtpEmail } = require("../utils/email.util");

const OTP_TTL_MS = 10 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const GENERIC_RESPONSE = "If an account exists with this email, a password reset OTP has been sent.";
const INVALID_OTP_MESSAGE = "Invalid or expired OTP.";
const OTP_FIELDS = "+resetPasswordOtp +resetPasswordOtpExpiresAt +resetPasswordOtpAttempts +passwordResetTokenHash +passwordResetTokenExpiresAt";

const generateOtp = () => String(crypto.randomInt(100000, 1000000));
const hashResetToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const clearOtp = (customer) => {
  customer.resetPasswordOtp = undefined;
  customer.resetPasswordOtpExpiresAt = undefined;
  customer.resetPasswordOtpAttempts = 0;
};

const requestPasswordReset = async (emailValue) => {
  const email = String(emailValue).trim().toLowerCase();
  const customer = await Customer.findOne({ email }).select(OTP_FIELDS);
  if (!customer) return { message: GENERIC_RESPONSE };

  const otp = generateOtp();
  customer.resetPasswordOtp = await bcrypt.hash(otp, 10);
  customer.resetPasswordOtpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
  customer.resetPasswordOtpAttempts = 0;
  customer.passwordResetTokenHash = undefined;
  customer.passwordResetTokenExpiresAt = undefined;
  await customer.save();

  try {
    await sendPasswordResetOtpEmail(customer.email, customer.name, otp);
  } catch (emailError) {
    console.error("Customer password reset email failed:", {
      message: emailError.message,
      code: emailError.code,
      response: emailError.response,
      command: emailError.command,
    });
    clearOtp(customer);
    try {
      await customer.save();
    } catch (cleanupError) {
      console.error("Could not clear undelivered customer reset OTP:", cleanupError);
    }
  }

  return { message: GENERIC_RESPONSE };
};

const verifyResetOtp = async (emailValue, otp) => {
  const email = String(emailValue).trim().toLowerCase();
  const customer = await Customer.findOne({ email }).select(OTP_FIELDS);
  if (
    !customer ||
    !customer.resetPasswordOtp ||
    !customer.resetPasswordOtpExpiresAt ||
    customer.resetPasswordOtpAttempts >= MAX_OTP_ATTEMPTS
  ) {
    throw new AppError(INVALID_OTP_MESSAGE, 400);
  }

  if (customer.resetPasswordOtpExpiresAt.getTime() <= Date.now()) {
    clearOtp(customer);
    await customer.save();
    throw new AppError(INVALID_OTP_MESSAGE, 400);
  }

  const matches = await bcrypt.compare(otp, customer.resetPasswordOtp);
  if (!matches) {
    const updated = await Customer.findOneAndUpdate(
      {
        _id: customer._id,
        resetPasswordOtp: customer.resetPasswordOtp,
        resetPasswordOtpAttempts: { $lt: MAX_OTP_ATTEMPTS },
      },
      { $inc: { resetPasswordOtpAttempts: 1 } },
      { new: true }
    ).select("+resetPasswordOtpAttempts");
    if (updated?.resetPasswordOtpAttempts >= MAX_OTP_ATTEMPTS) {
      await Customer.updateOne(
        { _id: customer._id, resetPasswordOtpAttempts: { $gte: MAX_OTP_ATTEMPTS } },
        { $unset: { resetPasswordOtp: 1, resetPasswordOtpExpiresAt: 1 } }
      );
    }
    throw new AppError(INVALID_OTP_MESSAGE, 400);
  }

  const resetToken = crypto.randomBytes(32).toString("hex");
  const updated = await Customer.findOneAndUpdate(
    {
      _id: customer._id,
      resetPasswordOtp: customer.resetPasswordOtp,
      resetPasswordOtpExpiresAt: { $gt: new Date() },
      resetPasswordOtpAttempts: { $lt: MAX_OTP_ATTEMPTS },
    },
    {
      $set: {
        passwordResetTokenHash: hashResetToken(resetToken),
        passwordResetTokenExpiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        resetPasswordOtpAttempts: 0,
      },
      $unset: {
        resetPasswordOtp: 1,
        resetPasswordOtpExpiresAt: 1,
      },
    },
    { new: true }
  );
  if (!updated) throw new AppError(INVALID_OTP_MESSAGE, 400);

  return {
    message: "OTP verified. You can now set a new password.",
    resetToken,
  };
};

const resetPassword = async (resetToken, newPassword) => {
  const passwordHash = await bcrypt.hash(newPassword, 12);
  const customer = await Customer.findOneAndUpdate(
    {
      passwordResetTokenHash: hashResetToken(resetToken),
      passwordResetTokenExpiresAt: { $gt: new Date() },
    },
    {
      $set: { password: passwordHash },
      $unset: {
        passwordResetTokenHash: 1,
        passwordResetTokenExpiresAt: 1,
      },
    },
    { new: false }
  );
  if (!customer) throw new AppError("Invalid or expired reset token.", 400);

  return { message: "Password reset successfully. You can now log in." };
};

module.exports = { requestPasswordReset, verifyResetOtp, resetPassword };
