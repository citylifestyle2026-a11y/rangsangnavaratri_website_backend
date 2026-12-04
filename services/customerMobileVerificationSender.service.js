const AppError = require("../utils/AppError");
const whatsappService = require("./whatsapp.service");

const sendCustomerMobileVerificationOtp = ({ phone, otp }) => {
  const templateName = process.env.CHATBOX_OTP_TEMPLATE_NAME;
  if (!templateName) {
    throw new AppError("Mobile verification WhatsApp template is not configured.", 500);
  }

  return whatsappService.sendTemplateMessage({
    phone,
    templateName,
    languageCode: process.env.CHATBOX_OTP_TEMPLATE_LANGUAGE || "en",
    bodyParams: [otp],
  });
};

module.exports = sendCustomerMobileVerificationOtp;
