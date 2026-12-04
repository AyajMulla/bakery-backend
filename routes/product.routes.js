const express = require("express");
const axios = require("axios");
const router = express.Router();
const Product = require("../models/Product");
const auth = require("../middleware/auth.route");
const checkRole = require("../middleware/role");
const { validate, productSchema } = require("../middleware/validation");

function parseExternalProduct(barcode, offProduct) {
  const rawName = (
    offProduct?.product_name_en ||
    offProduct?.product_name ||
    ""
  ).trim();
  const firstBrand = String(offProduct?.brands || "")
    .split(",")[0]
    .trim();

  let name = rawName;
  if (firstBrand && rawName && !rawName.toLowerCase().includes(firstBrand.toLowerCase())) {
    name = `${firstBrand} ${rawName}`;
  } else if (!name && firstBrand) {
    name = firstBrand;
  }

  const quantityStr = String(offProduct?.quantity || "").trim();
  const match = quantityStr.match(/(\d+(?:\.\d+)?)\s*(ml|l|g|kg)\b/i);
  let capacity = "";
  let unit = "";
  if (match) {
    const val = parseFloat(match[1]);
    unit = match[2].toLowerCase();
    if (!isNaN(val) && val > 0) {
      capacity = unit === "l" || unit === "kg" ? Math.round(val * 1000) : Math.round(val);
    }
  }

  const categories = Array.isArray(offProduct?.categories_tags)
    ? offProduct.categories_tags.join(" ").toLowerCase()
    : "";

  const isDrink =
    unit === "ml" ||
    unit === "l" ||
    /(beverage|drink|soda|cola|juice|water|tea|coffee|energy)/.test(categories);

  return {
    barcode,
    name: name.trim(),
    category: name ? (isDrink ? "Cold Drink" : "Bakery") : "",
    capacity
  };
}

/* =========================
   GET ALL PRODUCTS
========================= */
router.get("/", auth, async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    res.json(products);
  } catch (error) {
    console.error("GET PRODUCTS ERROR:", error);
    res.status(500).json({ message: "Failed to fetch products" });
  }
});

/* =========================
   BARCODE LOOKUP (STORE + OPEN FOOD FACTS)
   GET /api/products/barcode/:code
========================= */
router.get("/barcode/:code", auth, async (req, res) => {
  const code = String(req.params.code || "").trim();
  if (!code) {
    return res.status(400).json({ message: "Barcode is required" });
  }

  try {
    const existing = await Product.findOne({ barcode: code });
    if (existing) {
      return res.json({
        foundInStore: true,
        foundExternal: false,
        product: existing
      });
    }

    let suggestion = {
      barcode: code,
      name: "",
      category: "",
      capacity: ""
    };
    let foundExternal = false;

    try {
      const resp = await axios.get(
        `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`,
        {
          params: {
            fields: "product_name,product_name_en,brands,quantity,categories_tags"
          },
          timeout: 4500,
          headers: {
            "User-Agent": "TajEnterprisesBakeryPOS/1.0"
          }
        }
      );

      if (resp.data?.status === 1 && resp.data?.product) {
        suggestion = parseExternalProduct(code, resp.data.product);
        foundExternal = Boolean(suggestion.name);
      }
    } catch {
      // External lookup is best-effort; fallback cleanly to manual name
    }

    res.json({
      foundInStore: false,
      foundExternal,
      suggestion
    });
  } catch (error) {
    console.error("BARCODE LOOKUP ERROR:", error);
    res.status(500).json({ message: "Barcode lookup failed" });
  }
});

/* =========================
   ADD PRODUCT (SAFE)
========================= */
router.post("/", auth, checkRole(["owner"]), validate(productSchema), async (req, res) => {
  try {
    const {
      name,
      category,
      capacity,
      quantity,
      buyingPrice,
      sellingPrice,
      expiryDate,
      barcode
    } = req.body;

    // 🔒 VALIDATION
    if (
      !name ||
      !category ||
      isNaN(capacity) ||
      isNaN(quantity) ||
      isNaN(buyingPrice) ||
      isNaN(sellingPrice)
    ) {
      return res.status(400).json({
        message: "Invalid input data"
      });
    }

    const product = new Product({
      name,
      category,
      capacity: Number(capacity),
      quantity: Number(quantity),
      buyingPrice: Number(buyingPrice),
      sellingPrice: Number(sellingPrice),
      soldQty: 0,
      expiryDate: expiryDate ? new Date(expiryDate) : undefined,
      barcode: barcode ? String(barcode).trim() : ""
    });

    await product.save();
    res.status(201).json(product);

  } catch (error) {
    console.error("ADD PRODUCT ERROR:", error);
    res.status(500).json({ message: "Failed to add product" });
  }
});

/* =========================
   UPDATE PRODUCT
========================= */
router.put("/:id", auth, checkRole(["owner"]), async (req, res) => {
  try {
    const updated = await Product.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    res.json(updated);
  } catch (error) {
    console.error("UPDATE PRODUCT ERROR:", error);
    res.status(500).json({ message: "Update failed" });
  }
});

/* =========================
   DELETE PRODUCT
========================= */
router.delete("/:id", auth, checkRole(["owner"]), async (req, res) => {
  try {
    await Product.findByIdAndDelete(req.params.id);
    res.json({ message: "Product deleted" });
  } catch (error) {
    console.error("DELETE PRODUCT ERROR:", error);
    res.status(500).json({ message: "Delete failed" });
  }
});

module.exports = router;   // ✅ REQUIRED
