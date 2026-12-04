const mongoose = require("mongoose");

const customerNotificationSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      default: null,
      index: true,
    },
    recipientMobile: { type: String, trim: true, default: "", index: true },
    type: {
      type: String,
      enum: [
        "ticket-booking",
        "ticket-transfer",
        "ticket-cancel",
        "event-update",
        "coupon",
        "update",
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    couponCode: { type: String, trim: true, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    readAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

customerNotificationSchema.index({ customerId: 1, createdAt: -1 });
customerNotificationSchema.index({ recipientMobile: 1, createdAt: -1 });
customerNotificationSchema.index(
  { recipientMobile: 1, type: 1, "metadata.bookingId": 1 },
  { unique: true, partialFilterExpression: { type: "ticket-booking" } }
);

module.exports = mongoose.model("CustomerNotification", customerNotificationSchema);
