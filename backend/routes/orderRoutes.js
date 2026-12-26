
const express = require("express");
const router = express.Router();

const Order = require("../models/Order");
const Food = require("../models/Food");
const authMiddleware = require("../middleware/authMiddleware");

// CREATE NEW ORDER (Login Required)
router.post("/", authMiddleware, async (req, res) => {
  try {
    const { customer, items } = req.body;

    // Validate customer details
    if (
      !customer ||
      !customer.name?.trim() ||
      !customer.phone?.trim() ||
      !customer.address?.trim()
    ) {
      return res.status(400).json({
        message: "Please provide valid customer details"
      });
    }

    // Validate phone number
    if (!/^[0-9]{10}$/.test(customer.phone)) {
      return res.status(400).json({
        message: "Please enter a valid 10-digit phone number"
      });
    }

    // Validate cart
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        message: "Cart is empty"
      });
    }

    const orderItems = [];

    // Fetch food details from database
    for (const item of items) {
      const food = await Food.findById(item.foodId);

      if (!food) {
        return res.status(400).json({
          message: "Food item not found"
        });
      }

      const quantity = Number(item.quantity);

      if (!Number.isInteger(quantity) || quantity < 1) {
        return res.status(400).json({
          message: "Invalid item quantity"
        });
      }

      orderItems.push({
        foodId: food._id,
        name: food.name,
        price: food.price,
        quantity: quantity
      });
    }

    // Calculate total amount
    const totalAmount = orderItems.reduce(
      (total, item) => total + item.price * item.quantity,
      0
    );

    // Save order with logged-in user's ID
    const newOrder = new Order({
      userId: req.user.userId,
      customer,
      items: orderItems,
      totalAmount
    });

    const savedOrder = await newOrder.save();

    res.status(201).json({
      message: "Order placed successfully",
      order: savedOrder
    });

  } catch (error) {
    res.status(500).json({
      message: "Error placing order",
      error: error.message
    });
  }
});


// GET ONLY LOGGED-IN USER'S ORDERS
router.get("/", authMiddleware, async (req, res) => {
  try {
    const orders = await Order.find({
      userId: req.user.userId
    }).sort({ createdAt: -1 });

    res.status(200).json(orders);

  } catch (error) {
    res.status(500).json({
      message: "Error fetching orders",
      error: error.message
    });
  }
});

module.exports = router;
