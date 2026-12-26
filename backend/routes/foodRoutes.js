
const express = require("express");
const router = express.Router();
const Food = require("../models/Food");

// GET all food items
router.get("/", async (req, res) => {
    try {
        const foods = await Food.find();

        res.status(200).json(foods);
    } catch (error) {
        res.status(500).json({
            message: "Error fetching food items",
            error: error.message
        });
    }
});

// POST new food item
router.post("/", async (req, res) => {
    try {
        const newFood = new Food(req.body);
        const savedFood = await newFood.save();

        res.status(201).json({
            message: "Food added successfully",
            food: savedFood
        });
    } catch (error) {
        res.status(400).json({
            message: "Error adding food",
            error: error.message
        });
    }
});

// UPDATE food image or details
router.put("/:id", async (req, res) => {
    try {
        const updatedFood = await Food.findByIdAndUpdate(
            req.params.id,
            { $set: req.body },
            { new: true, runValidators: true }
        );

        if (!updatedFood) {
            return res.status(404).json({
                message: "Food not found"
            });
        }

        res.status(200).json({
            message: "Food updated successfully",
            food: updatedFood
        });
    } catch (error) {
        res.status(500).json({
            message: "Error updating food",
            error: error.message
        });
    }
});

module.exports = router;
