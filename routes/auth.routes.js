const router = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const auth = require("../middleware/auth.route");
const checkRole = require("../middleware/role");

/* =========================
   LOGIN
========================= */
router.post("/login", async (req, res) => {
  try {
    const { mobile, password } = req.body;

    if (!mobile || !password) {
      return res.status(400).json({ msg: "All fields required" });
    }

    const user = await User.findOne({ mobile: String(mobile).trim() });
    if (!user) {
      return res.status(400).json({ msg: "Invalid credentials" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ msg: "Invalid credentials" });
    }

    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    res.json({
      token,
      user: {
        id: user._id,
        username: user.username || user.mobile,
        email: user.email,
        mobile: user.mobile,
        role: user.role
      }
    });

  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ msg: "Server error" });
  }
});

/* =========================
   GET ALL USERS (OWNER ONLY)
   GET /api/auth/users
========================= */
router.get("/users", auth, checkRole(["owner"]), async (req, res) => {
  try {
    const users = await User.find()
      .select("-password -resetOtp -resetOtpExpiry")
      .sort({ createdAt: -1 });
    res.json(users);
  } catch (err) {
    console.error("Get users error:", err);
    res.status(500).json({ message: "Failed to fetch users" });
  }
});

/* =========================
   ADD NEW USER / OWNER (OWNER ONLY)
   POST /api/auth/users
========================= */
router.post("/users", auth, checkRole(["owner"]), async (req, res) => {
  try {
    const { username, mobile, email, password, role } = req.body;

    if (!username || !mobile || !email || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const normalizedMobile = String(mobile).trim();
    const trimmedName = String(username).trim();

    if (String(password).length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    const assignedRole = role === "staff" ? "staff" : "owner";

    const existing = await User.findOne({
      $or: [{ email: normalizedEmail }, { mobile: normalizedMobile }]
    });

    if (existing) {
      return res.status(400).json({
        message: "A user with this email or mobile number already exists"
      });
    }

    const created = await User.create({
      username: trimmedName,
      mobile: normalizedMobile,
      email: normalizedEmail,
      password: String(password),
      role: assignedRole
    });

    res.status(201).json({
      _id: created._id,
      username: created.username,
      mobile: created.mobile,
      email: created.email,
      role: created.role,
      createdAt: created.createdAt
    });
  } catch (err) {
    console.error("Create user error:", err);
    res.status(500).json({ message: "Failed to create user" });
  }
});

/* =========================
   DELETE USER (OWNER ONLY)
   DELETE /api/auth/users/:id
========================= */
router.delete("/users/:id", auth, checkRole(["owner"]), async (req, res) => {
  try {
    if (String(req.params.id) === String(req.user.id)) {
      return res.status(400).json({ message: "You cannot delete your own account" });
    }

    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ message: "User not found" });
    }

    if (target.role === "owner") {
      const ownerCount = await User.countDocuments({ role: "owner" });
      if (ownerCount <= 1) {
        return res.status(400).json({ message: "Cannot delete the last owner account" });
      }
    }

    await User.findByIdAndDelete(req.params.id);
    res.json({ message: "User removed successfully" });
  } catch (err) {
    console.error("Delete user error:", err);
    res.status(500).json({ message: "Failed to delete user" });
  }
});

module.exports = router;
