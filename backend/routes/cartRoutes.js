
const express = require("express");
const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const Cart = require("../models/Cart");
const Dish = require("../models/Dish");
const Restaurant = require("../models/Restaurant");

// GET USER CART
router.get("/", authMiddleware, async (req, res) => {
    try {
        const cart = await Cart.findOne({
            userId: req.user.userId
        });

        res.status(200).json(
            cart || {
                items: [],
                totalAmount: 0
            }
        );

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch cart"
        });
    }
});

// ADD DISH TO CART
router.post("/add", authMiddleware, async (req, res) => {
    try {
        const { dishId, quantity = 1 } = req.body;

        if (
            !dishId ||
            !Number.isInteger(quantity) ||
            quantity < 1 ||
            quantity > 50
        ) {
            return res.status(400).json({
                message: "Valid dishId and quantity are required"
            });
        }

        const dish = await Dish.findOne({ id: dishId });

        if (!dish) {
            return res.status(404).json({
                message: "Dish not found"
            });
        }

        const restaurant = await Restaurant.findOne({
            id: dish.restaurant_id
        });

        if (!restaurant || !restaurant.is_open) {
            return res.status(400).json({
                message: "Restaurant is closed or unavailable"
            });
        }

        const user = await require("../models/User").findById(
            req.user.userId
        );

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        const profile = user.profile || {};

        // DIET GUARDRAIL
        if (
            profile.diet === "veg" &&
            dish.veg_type !== "veg"
        ) {
            return res.status(400).json({
                message: "This dish does not match your vegetarian diet"
            });
        }

        if (
            profile.diet === "jain" &&
            !dish.jain_friendly
        ) {
            return res.status(400).json({
                message: "This dish is not Jain-friendly"
            });
        }

        if (
            profile.diet === "eggetarian" &&
            dish.veg_type === "nonveg"
        ) {
            return res.status(400).json({
                message: "This dish does not match your eggetarian diet"
            });
        }

        // ALLERGEN GUARDRAIL
        const userAllergens = (profile.allergens || [])
            .map(item => item.toLowerCase());

        const dishAllergens = (dish.allergens || [])
            .map(item => item.toLowerCase());

        const matchedAllergens = userAllergens.filter(
            item => dishAllergens.includes(item)
        );

        if (matchedAllergens.length > 0) {
            return res.status(400).json({
                message: "Dish contains your restricted allergens",
                allergens: matchedAllergens
            });
        }

        let cart = await Cart.findOne({
            userId: req.user.userId
        });

        if (!cart) {
            cart = new Cart({
                userId: req.user.userId,
                items: []
            });
        }

        // SINGLE RESTAURANT PER CART
        if (
            cart.items.length > 0 &&
            cart.items.some(
                item => item.restaurantId !== restaurant.id
            )
        ) {
            return res.status(400).json({
                message: "Please clear your cart before choosing another restaurant"
            });
        }

        const existingItem = cart.items.find(
            item => item.dishId === dish.id
        );

        if (existingItem) {
            existingItem.quantity += quantity;
        } else {
            cart.items.push({
                dishId: dish.id,
                restaurantId: restaurant.id,
                name: dish.name,
                price: dish.price,
                quantity
            });
        }

        cart.totalAmount = cart.items.reduce(
            (total, item) =>
                total + item.price * item.quantity,
            0
        );

        await cart.save();

        res.status(200).json({
            message: "Dish added to cart",
            cart
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to add dish to cart"
        });
    }
});

// REMOVE DISH FROM CART
router.delete("/remove/:dishId", authMiddleware, async (req, res) => {
    try {
        const cart = await Cart.findOne({
            userId: req.user.userId
        });

        if (!cart) {
            return res.status(404).json({
                message: "Cart not found"
            });
        }

        cart.items = cart.items.filter(
            item => item.dishId !== req.params.dishId
        );

        cart.totalAmount = cart.items.reduce(
            (total, item) =>
                total + item.price * item.quantity,
            0
        );

        await cart.save();

        res.status(200).json({
            message: "Dish removed from cart",
            cart
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to remove dish"
        });
    }
});

// CLEAR CART
router.delete("/clear", authMiddleware, async (req, res) => {
    try {
        const cart = await Cart.findOne({
            userId: req.user.userId
        });

        if (!cart) {
            return res.status(404).json({
                message: "Cart not found"
            });
        }

        cart.items = [];
        cart.totalAmount = 0;

        await cart.save();

        res.status(200).json({
            message: "Cart cleared successfully",
            cart
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to clear cart"
        });
    }
});

module.exports = router;
