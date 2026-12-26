
const express = require("express");
const crypto = require("crypto");
const mongoose = require("mongoose");

const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const Cart = require("../models/Cart");
const User = require("../models/User");
const Restaurant = require("../models/Restaurant");
const Dish = require("../models/Dish");
const OrderConfirmation = require("../models/OrderConfirmation");
const GenieOrder = require("../models/GenieOrder");

// NORMALIZE TEXT
const normalize = (value) =>
  String(value || "").trim().toLowerCase();

// VALIDATE DISHES AGAINST USER PROFILE
async function validateOrderItems(items, user, restaurantId) {
  const dishIds = items.map((item) => item.dishId);

  const dishes = await Dish.find({
    id: { $in: dishIds }
  });

  if (dishes.length !== dishIds.length) {
    throw new Error("One or more dishes are unavailable");
  }

  const dishMap = new Map(
    dishes.map((dish) => [dish.id, dish])
  );

  const validatedItems = [];

  for (const item of items) {
    const dish = dishMap.get(item.dishId);

    if (!dish || dish.restaurant_id !== restaurantId) {
      throw new Error("Invalid dish or restaurant");
    }

    if (Number(dish.price) !== Number(item.price)) {
      throw new Error(
        `Price changed for ${dish.name}. Please preview your cart again.`
      );
    }

    const diet = user.profile?.diet || "veg";

    if (diet === "veg" && dish.veg_type !== "veg") {
      throw new Error(
        "Your cart contains a non-vegetarian or egg dish"
      );
    }

    if (
      diet === "jain" &&
      (!dish.jain_friendly || dish.veg_type !== "veg")
    ) {
      throw new Error(
        "Your cart contains a dish that is not Jain-friendly"
      );
    }

    if (
      diet === "eggetarian" &&
      dish.veg_type === "nonveg"
    ) {
      throw new Error(
        "Your cart contains a non-vegetarian dish"
      );
    }

    const userAllergens = (
      user.profile?.allergens || []
    ).map(normalize);

    const dishAllergens = (
      dish.allergens || []
    ).map(normalize);

    const hasAllergen = userAllergens.some(
      (allergen) => dishAllergens.includes(allergen)
    );

    if (hasAllergen) {
      throw new Error(
        `Allergen restriction matched for ${dish.name}`
      );
    }

    validatedItems.push({
      dishId: dish.id,
      restaurantId: dish.restaurant_id,
      name: dish.name,
      price: Number(dish.price),
      quantity: Number(item.quantity)
    });
  }

  return validatedItems;
}

// CHECK WHETHER CART STILL MATCHES PREVIEW
function cartMatchesConfirmation(cart, confirmation) {
  if (!cart || cart.items.length !== confirmation.items.length) {
    return false;
  }

  const cartItems = cart.items.map((item) => ({
    dishId: item.dishId,
    restaurantId: item.restaurantId,
    name: item.name,
    price: Number(item.price),
    quantity: Number(item.quantity)
  }));

  const confirmedItems = confirmation.items.map((item) => ({
    dishId: item.dishId,
    restaurantId: item.restaurantId,
    name: item.name,
    price: Number(item.price),
    quantity: Number(item.quantity)
  }));

  const sortItems = (items) =>
    items.sort((a, b) => a.dishId.localeCompare(b.dishId));

  return (
    JSON.stringify(sortItems(cartItems)) ===
    JSON.stringify(sortItems(confirmedItems))
  );
}

// VALIDATE MONGODB ORDER ID
function isValidOrderId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// =====================================
// PREVIEW ORDER
// =====================================
router.post("/preview", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { highValueConfirmed = false } = req.body;

    const user = await User.findById(userId);
    const cart = await Cart.findOne({ userId });

    if (!user || !cart || cart.items.length === 0) {
      return res.status(400).json({
        message: "Cart is empty"
      });
    }

    const deliveryAddress = user.profile?.address?.trim();

    if (!deliveryAddress) {
      return res.status(400).json({
        message: "Please add your delivery address to your profile"
      });
    }

    const restaurantIds = [
      ...new Set(cart.items.map((item) => item.restaurantId))
    ];

    if (restaurantIds.length !== 1) {
      return res.status(400).json({
        message: "Cart must contain items from one restaurant only"
      });
    }

    const restaurantId = restaurantIds[0];

    const restaurant = await Restaurant.findOne({
      id: restaurantId
    });

    if (!restaurant || !restaurant.is_open) {
      return res.status(400).json({
        message: "Restaurant is closed or unavailable"
      });
    }

    const validatedItems = await validateOrderItems(
      cart.items,
      user,
      restaurantId
    );

    const totalAmount = validatedItems.reduce(
      (total, item) =>
        total + item.price * item.quantity,
      0
    );

    if (totalAmount > 2000 && highValueConfirmed !== true) {
      return res.status(400).json({
        message: "Order is above ₹2000. Additional confirmation is required.",
        totalAmount,
        requiresExtraConfirmation: true
      });
    }

    const confirmationId = crypto.randomUUID();

    await OrderConfirmation.create({
      userId,
      confirmationId,
      restaurantId,
      deliveryAddress,
      items: validatedItems,
      totalAmount,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      used: false
    });

    return res.status(200).json({
      message: "Please review your order and confirm before placing it.",
      confirmationId,
      restaurant: restaurant.name,
      deliveryAddress,
      items: validatedItems,
      totalAmount,
      expiresInMinutes: 10
    });

  } catch (error) {
    console.error("PREVIEW ORDER ERROR:", error.message);

    return res.status(400).json({
      message: error.message || "Error previewing order"
    });
  }
});

// =====================================
// PLACE ORDER
// =====================================
router.post("/place", authMiddleware, async (req, res) => {
  let usedConfirmation = null;

  try {
    const userId = req.user.userId;
    const { confirmationId } = req.body;

    if (!confirmationId) {
      return res.status(400).json({
        message: "Valid confirmationId is required"
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    const confirmation = await OrderConfirmation.findOne({
      userId,
      confirmationId,
      used: false,
      expiresAt: { $gt: new Date() }
    });

    if (!confirmation) {
      return res.status(400).json({
        message: "Invalid, expired, or already-used confirmation ID"
      });
    }

    if (
      user.profile?.address?.trim() !==
      confirmation.deliveryAddress
    ) {
      return res.status(400).json({
        message: "Delivery address changed. Please preview your order again."
      });
    }

    const cart = await Cart.findOne({ userId });

    if (!cartMatchesConfirmation(cart, confirmation)) {
      return res.status(400).json({
        message: "Cart changed after preview. Please preview your order again."
      });
    }

    const restaurant = await Restaurant.findOne({
      id: confirmation.restaurantId
    });

    if (!restaurant || !restaurant.is_open) {
      return res.status(400).json({
        message: "Restaurant is closed or unavailable"
      });
    }

    const validatedItems = await validateOrderItems(
      confirmation.items,
      user,
      confirmation.restaurantId
    );

    const totalAmount = validatedItems.reduce(
      (total, item) =>
        total + item.price * item.quantity,
      0
    );

    if (totalAmount !== Number(confirmation.totalAmount)) {
      return res.status(400).json({
        message: "Order total changed. Please preview again."
      });
    }

    // ATOMIC ONE-TIME CONFIRMATION
    usedConfirmation = await OrderConfirmation.findOneAndUpdate(
      {
        _id: confirmation._id,
        userId,
        used: false,
        expiresAt: { $gt: new Date() }
      },
      {
        $set: { used: true }
      },
      { new: true }
    );

    if (!usedConfirmation) {
      return res.status(400).json({
        message: "Confirmation ID has already been used or expired"
      });
    }

    const order = await GenieOrder.create({
      userId,
      restaurantId: confirmation.restaurantId,
      items: validatedItems,
      totalAmount,
      deliveryAddress: confirmation.deliveryAddress,
      status: "PLACED"
    });

    await Cart.findOneAndUpdate(
      { userId },
      {
        $set: {
          items: [],
          totalAmount: 0
        }
      }
    );

    return res.status(201).json({
      message: "Order placed successfully",
      order
    });

  } catch (error) {
    console.error("PLACE ORDER ERROR:", error.message);

    if (usedConfirmation) {
      await OrderConfirmation.updateOne(
        {
          _id: usedConfirmation._id,
          userId: req.user.userId,
          used: true
        },
        {
          $set: { used: false }
        }
      );
    }

    return res.status(400).json({
      message: error.message || "Error placing order"
    });
  }
});

// =====================================
// TRACK ORDER
// =====================================
router.get("/track/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidOrderId(id)) {
      return res.status(400).json({
        message: "Invalid order ID"
      });
    }

    const order = await GenieOrder.findOne({
      _id: id,
      userId: req.user.userId
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found"
      });
    }

    return res.status(200).json({
      message: "Order tracking details",
      orderId: order._id,
      restaurantId: order.restaurantId,
      items: order.items,
      status: order.status,
      totalAmount: order.totalAmount,
      deliveryAddress: order.deliveryAddress,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt
    });

  } catch (error) {
    console.error("TRACK ORDER ERROR:", error.message);

    return res.status(500).json({
      message: "Unable to track order"
    });
  }
});

// =====================================
// ORDER STATUS SIMULATOR
// =====================================
router.patch("/simulate/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidOrderId(id)) {
      return res.status(400).json({
        message: "Invalid order ID"
      });
    }

    const order = await GenieOrder.findOne({
      _id: id,
      userId: req.user.userId
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found"
      });
    }

    const statusFlow = [
      "PLACED",
      "ACCEPTED",
      "PREPARING",
      "OUT_FOR_DELIVERY",
      "DELIVERED"
    ];

    const currentIndex = statusFlow.indexOf(order.status);

    if (currentIndex === -1 || currentIndex === statusFlow.length - 1) {
      return res.status(400).json({
        message: "Order cannot be moved to the next status",
        currentStatus: order.status
      });
    }

    const previousStatus = order.status;
    order.status = statusFlow[currentIndex + 1];

    await order.save();

    return res.status(200).json({
      message: "Order status updated successfully",
      orderId: order._id,
      previousStatus,
      currentStatus: order.status
    });

  } catch (error) {
    console.error("SIMULATE ORDER ERROR:", error.message);

    return res.status(500).json({
      message: "Unable to update order status"
    });
  }
});

// =====================================
// CANCEL ORDER (ATOMIC)
// =====================================
router.patch("/cancel/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.userId;

    if (!isValidOrderId(id)) {
      return res.status(400).json({
        message: "Invalid order ID"
      });
    }

    // Only PLACED or ACCEPTED orders can be cancelled.
    const cancelledOrder = await GenieOrder.findOneAndUpdate(
      {
        _id: id,
        userId,
        status: { $in: ["PLACED", "ACCEPTED"] }
      },
      {
        $set: { status: "CANCELLED" }
      },
      {
        new: true
      }
    );

    if (cancelledOrder) {
      return res.status(200).json({
        message: "Order cancelled successfully",
        orderId: cancelledOrder._id,
        status: cancelledOrder.status
      });
    }

    // Check whether order exists but cannot be cancelled.
    const order = await GenieOrder.findOne({
      _id: id,
      userId
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found"
      });
    }

    return res.status(400).json({
      message: "Order cannot be cancelled at this stage",
      currentStatus: order.status
    });

  } catch (error) {
    console.error("CANCEL ORDER ERROR:", error.message);

    return res.status(500).json({
      message: "Unable to cancel order"
    });
  }
});

module.exports = router;
