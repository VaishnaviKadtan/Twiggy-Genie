const mongoose = require("mongoose");

const restaurantSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
    unique: true
  },
  name: String,
  city: String,
  cuisine: String,
  description: String,
  lat: Number,
  lng: Number,
  rating: Number,
  open_hours: String,
  is_open: Boolean,
  price_band: Number
});

module.exports = mongoose.model("Restaurant", restaurantSchema);