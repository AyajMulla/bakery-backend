const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    category: { type: String, required: true },
    capacity: { type: Number, required: true }, // ONLY NUMBER
    quantity: { type: Number, required: true },
    buyingPrice: { type: Number, required: true },
    sellingPrice: { type: Number, required: true },
    soldQty: { type: Number, default: 0 },
    expiryDate: { type: Date },
    barcode: { type: String, trim: true, default: "" },
    unitsPerPack: { type: Number, default: 1, min: 1 },
    packBarcode: { type: String, trim: true, default: "" },
    extraBarcodes: { type: [String], default: [] }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Product", productSchema);
