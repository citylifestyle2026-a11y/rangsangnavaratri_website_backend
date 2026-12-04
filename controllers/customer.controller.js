const asyncHandler = require("../utils/asyncHandler");
const customerService = require("../services/customer.service");
const customerMobileVerificationService = require("../services/customerMobileVerification.service");
const customerPasswordResetService = require("../services/customerPasswordReset.service");

const sendMobileVerificationOtp = asyncHandler(async (req, res) => {
  const result = await customerMobileVerificationService.sendOtp(req.customer._id);
  res.json({ success: true, ...result });
});

const verifyMobileVerificationOtp = asyncHandler(async (req, res) => {
  const result = await customerMobileVerificationService.verifyOtp(req.customer._id, req.body.otp);
  res.json({ success: true, ...result });
});

const signup = asyncHandler(async (req, res) => {
  const result = await customerService.signup(req.body);
  res.status(201).json({ success: true, ...result });
});

const login = asyncHandler(async (req, res) => {
  const result = await customerService.login(req.body);
  res.json({ success: true, ...result });
});

const getMe = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    message: "Profile loaded successfully",
    data: customerService.profileCustomer(req.customer),
  });
});

const updateMe = asyncHandler(async (req, res) => {
  const customer = await customerService.updateProfile(req.customer, req.body, req.file);
  res.json({ success: true, message: "Profile updated successfully", data: customer });
});

const changePassword = asyncHandler(async (req, res) => {
  const result = await customerService.changePassword(req.customer._id, req.body);
  res.json({ success: true, message: result.message, data: null });
});

const getTickets = asyncHandler(async (req, res) => {
  const result = await customerService.listTickets(req.customer, req.query);
  res.json({ success: true, ...result });
});

const transferTicket = asyncHandler(async (req, res) => {
  const result = await customerService.transferTicket(req.params.ticketId, req.customer, req.body);
  res.json({ success: true, ...result });
});

const cancelTicket = asyncHandler(async (req, res) => {
  const result = await customerService.cancelTicket(req.params.ticketId, req.customer);
  res.json({ success: true, ...result });
});

const forgotPassword = asyncHandler(async (req, res) => {
  const result = await customerPasswordResetService.requestPasswordReset(req.body.email);
  res.json({ success: true, ...result });
});

const verifyResetOtp = asyncHandler(async (req, res) => {
  const result = await customerPasswordResetService.verifyResetOtp(req.body.email, req.body.otp);
  res.json({ success: true, ...result });
});

const resetPassword = asyncHandler(async (req, res) => {
  const result = await customerPasswordResetService.resetPassword(req.body.resetToken, req.body.newPassword);
  res.json({ success: true, ...result });
});

module.exports = {
  sendMobileVerificationOtp,
  verifyMobileVerificationOtp,
  signup,
  login,
  getMe,
  updateMe,
  changePassword,
  getTickets,
  transferTicket,
  cancelTicket,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
};
