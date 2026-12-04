const mongoose = require("mongoose");

const khataTransactionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["credit", "payment"],
      required: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01
    },
    note: {
      type: String,
      trim: true,
      default: ""
    },
    date: {
      type: Date,
      default: Date.now
    }
  },
  { _id: true }
);

const khataCustomerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    phone: {
      type: String,
      trim: true,
      default: ""
    },
    note: {
      type: String,
      trim: true,
      default: ""
    },
    balance: {
      type: Number,
      default: 0,
      min: 0
    },
    transactions: {
      type: [khataTransactionSchema],
      default: []
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("KhataCustomer", khataCustomerSchema);
