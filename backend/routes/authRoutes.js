
const express = require("express");
const router = express.Router();

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const authMiddleware = require("../middleware/authMiddleware");

// SIGNUP
router.post("/signup", async (req, res) => {
    try {
        const { name, email, password, profile } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                message: "All fields are required"
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                message: "Password must be at least 6 characters"
            });
        }

        const existingUser = await User.findOne({
            email: email.toLowerCase().trim()
        });

        if (existingUser) {
            return res.status(409).json({
                message: "Email already registered"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = new User({
            name,
            email,
            password: hashedPassword,
            profile: {
                city: profile?.city || "",
                address: profile?.address || "",
                diet: profile?.diet || "veg",
                allergens: profile?.allergens || [],
                budget: profile?.budget ?? 500
            }
        });

        await newUser.save();

        res.status(201).json({
            message: "Signup successful!",
            user: {
                id: newUser._id,
                name: newUser.name,
                email: newUser.email,
                profile: newUser.profile
            }
        });

    } catch (error) {
        res.status(500).json({
            message: "Signup failed",
            error: error.message
        });
    }
});

// LOGIN
router.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        const user = await User.findOne({
            email: email.toLowerCase().trim()
        });

        if (!user) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const isMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!isMatch) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const token = jwt.sign(
            { userId: user._id },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        res.status(200).json({
            message: "Login successful!",
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                profile: user.profile
            }
        });

    } catch (error) {
        res.status(500).json({
            message: "Login failed",
            error: error.message
        });
    }
});

// GET PROFILE
router.get("/profile", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId)
            .select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        res.status(200).json({
            user
        });

    } catch (error) {
        res.status(500).json({
            message: "Error fetching profile"
        });
    }
});

// UPDATE PROFILE
router.patch("/profile", authMiddleware, async (req, res) => {
    try {
        const { city, address, diet, allergens, budget } = req.body;

        const allowedDiets = [
            "veg",
            "jain",
            "eggetarian",
            "nonveg"
        ];

        if (diet !== undefined && !allowedDiets.includes(diet)) {
            return res.status(400).json({
                message: "Invalid diet preference"
            });
        }

        if (allergens !== undefined && !Array.isArray(allergens)) {
            return res.status(400).json({
                message: "Allergens must be an array"
            });
        }

        if (
            budget !== undefined &&
            (!Number.isFinite(Number(budget)) || Number(budget) < 0)
        ) {
            return res.status(400).json({
                message: "Invalid budget"
            });
        }

        const updateFields = {};

        if (city !== undefined) {
            updateFields["profile.city"] = city.trim();
        }

        if (address !== undefined) {
            updateFields["profile.address"] = address.trim();
        }

        if (diet !== undefined) {
            updateFields["profile.diet"] = diet;
        }

        if (allergens !== undefined) {
            updateFields["profile.allergens"] = allergens;
        }

        if (budget !== undefined) {
            updateFields["profile.budget"] = Number(budget);
        }

        const user = await User.findByIdAndUpdate(
            req.user.userId,
            { $set: updateFields },
            { new: true, runValidators: true }
        ).select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        res.status(200).json({
            message: "Profile updated successfully!",
            user
        });

    } catch (error) {
        res.status(500).json({
            message: "Profile update failed"
        });
    }
});

module.exports = router;
