const router = require("express").Router();
const bcrypt = require("bcryptjs");
const axios = require("axios");
const User = require("../models/User");

/* ============================
   BREVO HTTP API SETUP
============================ */

/* ============================
   SEND OTP
   POST /api/otp/send
============================ */
router.post("/send", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email || typeof email !== "string" || !email.trim()) {
      return res.status(400).json({ message: "Email required" });
    }

    if (!process.env.MAIL_FROM || !process.env.BREVO_PASS) {
      console.error("OTP SEND CONFIG ERROR: Missing MAIL_FROM or BREVO_PASS env var");
      return res.status(500).json({
        message: "Email service is not configured on the server"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(400).json({ message: "Email not registered" });
    }

    // Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const hashedOtp = await bcrypt.hash(otp, 10);

    user.resetOtp = hashedOtp;
    user.resetOtpExpiry = Date.now() + 5 * 60 * 1000;
    await user.save();

    await axios.post(
      "https://api.brevo.com/v3/smtp/email",
      {
        sender: {
          name: "Taj Enterprises",
          email: process.env.MAIL_FROM
        },
        to: [{ email: normalizedEmail }],
        subject: "🔐 Password Reset OTP - Taj Enterprises",
        htmlContent: `
          <h2>Your OTP</h2>
          <p style="font-size:24px;font-weight:bold;">${otp}</p>
          <p>Valid for 5 minutes</p>
        `
      },
      {
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "api-key": process.env.BREVO_PASS
        }
      }
    );

    res.json({ message: "OTP sent successfully" });

  } catch (err) {
    const details = err.response?.data || err.message;
    console.error("OTP SEND ERROR:", details);
    res.status(500).json({
      message: "OTP send failed",
      error: err.response?.data?.message || err.message
    });
  }
});

/* ============================
   VERIFY OTP
============================ */
router.post("/verify", async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: "Invalid request" });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user || !user.resetOtp) {
      return res.status(400).json({ message: "Invalid OTP" });
    }

    if (user.resetOtpExpiry < Date.now()) {
      return res.status(400).json({ message: "OTP expired" });
    }

    const isValid = await bcrypt.compare(otp.trim(), user.resetOtp);
    if (!isValid) {
      return res.status(400).json({ message: "Invalid OTP" });
    }

    user.password = newPassword;
    user.resetOtp = undefined;
    user.resetOtpExpiry = undefined;
    await user.save();

    res.json({ message: "Password reset successful" });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;