const express = require("express");
const router = express.Router();
const KhataCustomer = require("../models/KhataCustomer");
const auth = require("../middleware/auth.route");
const checkRole = require("../middleware/role");

/* =========================
   GET ALL KHATA CUSTOMERS
   GET /api/khata
========================= */
router.get("/", auth, async (req, res) => {
  try {
    const customers = await KhataCustomer.find().sort({
      balance: -1,
      updatedAt: -1
    });
    res.json(customers);
  } catch (error) {
    console.error("GET KHATA ERROR:", error);
    res.status(500).json({ message: "Failed to fetch Khata customers" });
  }
});

/* =========================
   CREATE KHATA CUSTOMER
   POST /api/khata
========================= */
router.post("/", auth, async (req, res) => {
  try {
    const { name, phone, note, openingBalance } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: "Customer name is required" });
    }

    const initialAmount = Number(openingBalance || 0);
    if (isNaN(initialAmount) || initialAmount < 0) {
      return res.status(400).json({ message: "Opening balance cannot be negative" });
    }

    const transactions =
      initialAmount > 0
        ? [
            {
              type: "credit",
              amount: initialAmount,
              note: "Opening balance",
              date: new Date()
            }
          ]
        : [];

    const customer = await KhataCustomer.create({
      name: String(name).trim(),
      phone: phone ? String(phone).trim() : "",
      note: note ? String(note).trim() : "",
      balance: initialAmount,
      transactions
    });

    res.status(201).json(customer);
  } catch (error) {
    console.error("CREATE KHATA ERROR:", error);
    res.status(500).json({ message: "Failed to create Khata customer" });
  }
});

/* =========================
   RECORD CREDIT OR REPAYMENT
   POST /api/khata/:id/transaction
========================= */
router.post("/:id/transaction", auth, async (req, res) => {
  try {
    const { type, amount, note } = req.body;
    const numericAmount = Number(amount);

    if (!["credit", "payment"].includes(type)) {
      return res.status(400).json({ message: "Transaction type must be credit or payment" });
    }

    if (isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ message: "Amount must be greater than 0" });
    }

    const customer = await KhataCustomer.findById(req.params.id);
    if (!customer) {
      return res.status(404).json({ message: "Customer not found" });
    }

    if (type === "payment" && numericAmount > customer.balance) {
      return res.status(400).json({
        message: `Payment cannot exceed pending balance (₹${customer.balance})`
      });
    }

    customer.balance =
      type === "credit"
        ? Number((customer.balance + numericAmount).toFixed(2))
        : Number(Math.max(0, customer.balance - numericAmount).toFixed(2));

    customer.transactions.unshift({
      type,
      amount: numericAmount,
      note: note ? String(note).trim() : type === "credit" ? "Credit added" : "Repayment received",
      date: new Date()
    });

    await customer.save();
    res.json(customer);
  } catch (error) {
    console.error("KHATA TRANSACTION ERROR:", error);
    res.status(500).json({ message: "Failed to record transaction" });
  }
});

/* =========================
   DELETE KHATA CUSTOMER (OWNER ONLY)
   DELETE /api/khata/:id
========================= */
router.delete("/:id", auth, checkRole(["owner"]), async (req, res) => {
  try {
    const deleted = await KhataCustomer.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: "Customer not found" });
    }
    res.json({ message: "Customer removed", deletedId: deleted._id });
  } catch (error) {
    console.error("DELETE KHATA ERROR:", error);
    res.status(500).json({ message: "Failed to remove customer" });
  }
});

module.exports = router;
