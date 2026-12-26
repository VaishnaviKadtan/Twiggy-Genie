const mongoose = require("mongoose");

const dishSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
    unique: true
  },
  restaurant_id: {
    type: String,
    required: true
  },
  name: {
    type: String,
    required: true
  },
  veg_type: {
    type: String,
    enum: ["veg", "egg", "nonveg"],
    required: true
  },
  jain_friendly: Boolean,
  spice_level: Number,
  allergens: {
    type: [String],
    default: []
  },
  price: Number,
  prep_minutes: Number,
  rating: Number
});

module.exports = mongoose.model("Dish", dishSchema);