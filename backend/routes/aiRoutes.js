
const express = require("express");
const router = express.Router();

const Food = require("../models/Food");

// AI Food Recommendation API
router.post("/recommend", async (req, res) => {
  try {
    const { preference } = req.body;

    if (!preference || !preference.trim()) {
      return res.status(400).json({
        message: "Please enter your food preference"
      });
    }

    const foods = await Food.find();

    const searchText = preference.toLowerCase();

    const recommendations = foods.filter((food) => {
      const foodDetails = `
        ${food.name}
        ${food.description}
        ${food.category}
      `.toLowerCase();

      return searchText
        .split(" ")
        .some((word) => word.length > 2 && foodDetails.includes(word));
    });

    res.status(200).json({
      message: "Food recommendations generated",
      recommendations
    });

  } catch (error) {
    res.status(500).json({
      message: "Recommendation failed",
      error: error.message
    });
  }
});

module.exports = router;
