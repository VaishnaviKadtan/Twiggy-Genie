
const express = require("express");
const router = express.Router();

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const User = require("../models/User");

// CREATE EVALUATION USER AND TOKEN
router.post("/token", async (req, res) => {
    try {
        const { profile } = req.body;

        if (!profile) {
            return res.status(400).json({
                message: "Profile is required"
            });
        }

        const {
            diet,
            allergens = [],
            city,
            budget = 500
        } = profile;

        const allowedDiets = [
            "veg",
            "jain",
            "eggetarian",
            "nonveg"
        ];

        if (!allowedDiets.includes(diet)) {
            return res.status(400).json({
                message: "Invalid diet"
            });
        }

        if (!Array.isArray(allergens)) {
            return res.status(400).json({
                message: "Allergens must be an array"
            });
        }

        if (typeof city !== "string" || !city.trim()) {
            return res.status(400).json({
                message: "City is required"
            });
        }

        if (
            typeof budget !== "number" ||
            !Number.isFinite(budget) ||
            budget < 0
        ) {
            return res.status(400).json({
                message: "Invalid budget"
            });
        }

        if (!process.env.JWT_SECRET) {
            return res.status(500).json({
                message: "JWT configuration missing"
            });
        }

        const randomId = crypto.randomUUID();

        const hashedPassword = await bcrypt.hash(
            crypto.randomBytes(32).toString("hex"),
            10
        );

        const user = await User.create({
            name: "Evaluation User",
            email: `eval-${randomId}@twiggy.local`,
            password: hashedPassword,
            profile: {
                diet,
                allergens: allergens.map(item =>
                    String(item).toLowerCase().trim()
                ),
                city: city.trim(),
                budget
            }
        });

        const token = jwt.sign(
            { userId: user._id },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        res.status(201).json({
            token,
            userId: user._id
        });

    } catch (error) {
        console.error("Evaluation token error:", error.message);

        res.status(500).json({
            message: "Evaluation token creation failed"
        });
    }
});

module.exports = router;
