const mongoose = require("mongoose");

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    mobile: { type: String, required: true, unique: true, trim: true },
    mobileVerified: { type: Boolean, default: false },
    mobileVerificationOtpHash: { type: String, select: false },
    mobileVerificationOtpExpiresAt: { type: Date, select: false },
    mobileVerificationOtpAttempts: { type: Number, default: 0, select: false },
    mobileVerificationOtpResendAt: { type: Date, default: null, select: false },
    email: { type: String, trim: true, lowercase: true, sparse: true, unique: true },
    password: { type: String, required: true, select: false },
    profileImage: { type: String, default: "" },
    profileImagePublicId: { type: String, default: "" },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
    resetPasswordOtp: { type: String, select: false },
    resetPasswordOtpExpiresAt: { type: Date, select: false },
    resetPasswordOtpAttempts: { type: Number, default: 0, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetTokenExpiresAt: { type: Date, select: false },
  },
  { timestamps: true }
);

const resetMobileVerification = function (next) {
  const update = this.getUpdate();
  if (!update) return next();

  const resetFields = {
    mobileVerified: false,
    mobileVerificationOtpHash: null,
    mobileVerificationOtpExpiresAt: null,
    mobileVerificationOtpAttempts: 0,
    mobileVerificationOtpResendAt: null,
  };

  if (Array.isArray(update)) {
    const changesMobile = update.some((stage) =>
      ["$set", "$unset", "$setOnInsert"].some((operator) =>
        Object.prototype.hasOwnProperty.call(stage[operator] || {}, "mobile")
      ) ||
      Object.entries(stage.$rename || {}).some(([source, destination]) =>
        source === "mobile" || destination === "mobile"
      )
    );
    if (changesMobile) update.push({ $set: resetFields });
  } else {
    const changesMobile =
      Object.prototype.hasOwnProperty.call(update, "mobile") ||
      ["$set", "$unset", "$setOnInsert"].some((operator) =>
        Object.prototype.hasOwnProperty.call(update[operator] || {}, "mobile")
      ) ||
      Object.prototype.hasOwnProperty.call(update.$rename || {}, "mobile") ||
      Object.values(update.$rename || {}).includes("mobile");
    if (changesMobile) {
      if (Object.keys(update).some((key) => key.startsWith("$"))) {
        update.$set = { ...(update.$set || {}), ...resetFields };
      } else {
        Object.assign(update, resetFields);
      }
    }
  }

  this.setUpdate(update);
  next();
};

customerSchema.pre("save", function (next) {
  if (this.isModified("mobile")) {
    this.mobileVerified = false;
    this.mobileVerificationOtpHash = null;
    this.mobileVerificationOtpExpiresAt = null;
    this.mobileVerificationOtpAttempts = 0;
    this.mobileVerificationOtpResendAt = null;
  }
  next();
});

["findOneAndUpdate", "updateOne", "updateMany", "replaceOne", "findOneAndReplace"].forEach((operation) => {
  customerSchema.pre(operation, resetMobileVerification);
});

module.exports = mongoose.model("Customer", customerSchema);
