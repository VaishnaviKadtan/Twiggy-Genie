const mongoose = require("mongoose");

const orderConfirmationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    confirmationId: {
      type: String,
      required: true,
      unique: true
    },

    restaurantId: {
      type: String,
      required: true
    },

    deliveryAddress: {
      type: String,
      required: true
    },

    items: [
      {
        dishId: {
          type: String,
          required: true
        },
        restaurantId: {
          type: String,
          required: true
        },
        name: {
          type: String,
          required: true
        },
        price: {
          type: Number,
          required: true
        },
        quantity: {
          type: Number,
          required: true,
          min: 1
        }
      }
    ],

    totalAmount: {
      type: Number,
      required: true
    },

    expiresAt: {
      type: Date,
      required: true
    },

    used: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model(
  "OrderConfirmation",
  orderConfirmationSchema
);