
const express = require("express");
const router = express.Router();

const Restaurant = require("../models/Restaurant");
const Dish = require("../models/Dish");

// SEARCH RESTAURANTS
router.get("/search", async (req, res) => {
    try {
        const {
            city,
            cuisine,
            minRating,
            is_open,
            maxPriceBand
        } = req.query;

        const filter = {};

        if (city) {
            filter.city = {
                $regex: city,
                $options: "i"
            };
        }

        if (cuisine) {
            filter.cuisine = {
                $regex: cuisine,
                $options: "i"
            };
        }

        if (minRating !== undefined) {
            const rating = Number(minRating);

            if (
                !Number.isFinite(rating) ||
                rating < 0 ||
                rating > 5
            ) {
                return res.status(400).json({
                    message: "Rating must be between 0 and 5"
                });
            }

            filter.rating = { $gte: rating };
        }

        if (is_open !== undefined) {
            if (!["true", "false"].includes(is_open)) {
                return res.status(400).json({
                    message: "is_open must be true or false"
                });
            }

            filter.is_open = is_open === "true";
        }

        if (maxPriceBand !== undefined) {
            const priceBand = Number(maxPriceBand);

            if (
                !Number.isInteger(priceBand) ||
                priceBand < 1 ||
                priceBand > 3
            ) {
                return res.status(400).json({
                    message: "maxPriceBand must be 1, 2, or 3"
                });
            }

            filter.price_band = {
                $lte: priceBand
            };
        }

        const restaurants = await Restaurant.find(filter);

        res.status(200).json({
            total: restaurants.length,
            restaurants
        });

    } catch (error) {
        res.status(500).json({
            message: "Restaurant search failed",
            error: error.message
        });
    }
});

// GET ALL RESTAURANTS
router.get("/", async (req, res) => {
    try {
        const restaurants = await Restaurant.find();

        res.status(200).json(restaurants);

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch restaurants",
            error: error.message
        });
    }
});

// GET RESTAURANT BY ID
router.get("/:id", async (req, res) => {
    try {
        const restaurant = await Restaurant.findOne({
            id: req.params.id
        });

        if (!restaurant) {
            return res.status(404).json({
                message: "Restaurant not found"
            });
        }

        res.status(200).json(restaurant);

    } catch (error) {
        res.status(500).json({
            message: "Something went wrong",
            error: error.message
        });
    }
});

// GET RESTAURANT MENU WITH DISH FILTERS
router.get("/:id/menu", async (req, res) => {
    try {
        const restaurant = await Restaurant.findOne({
            id: req.params.id
        });

        if (!restaurant) {
            return res.status(404).json({
                message: "Restaurant not found"
            });
        }

        const {
            vegType,
            jainFriendly,
            maxPrice,
            excludeAllergens
        } = req.query;

        const filter = {
            restaurant_id: req.params.id
        };

        // VEG TYPE FILTER
        if (vegType !== undefined) {
            const allowedTypes = ["veg", "egg", "nonveg"];

            if (!allowedTypes.includes(vegType.toLowerCase())) {
                return res.status(400).json({
                    message: "vegType must be veg, egg, or nonveg"
                });
            }

            filter.veg_type = vegType.toLowerCase();
        }

        // JAIN FRIENDLY FILTER
        if (jainFriendly !== undefined) {
            if (!["true", "false"].includes(jainFriendly)) {
                return res.status(400).json({
                    message: "jainFriendly must be true or false"
                });
            }

            filter.jain_friendly = jainFriendly === "true";
        }

        // MAXIMUM DISH PRICE FILTER
        if (maxPrice !== undefined) {
            const price = Number(maxPrice);

            if (!Number.isFinite(price) || price < 0) {
                return res.status(400).json({
                    message: "maxPrice must be a valid positive number"
                });
            }

            filter.price = {
                $lte: price
            };
        }

        // ALLERGEN FILTER
        if (excludeAllergens !== undefined) {
            const allergens = excludeAllergens
                .split(",")
                .map(item => item.trim().toLowerCase())
                .filter(Boolean);

            if (allergens.length > 0) {
                filter.allergens = {
                    $nin: allergens
                };
            }
        }

        const dishes = await Dish.find(filter);

        res.status(200).json({
            restaurant: restaurant.name,
            total: dishes.length,
            dishes
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to fetch menu",
            error: error.message
        });
    }
});

module.exports = router;
