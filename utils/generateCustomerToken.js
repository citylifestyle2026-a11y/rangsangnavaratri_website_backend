const jwt = require("jsonwebtoken");

module.exports = (customerId) =>
  jwt.sign(
    { id: null, customerId: customerId.toString(), role: "customer" },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
