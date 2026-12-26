
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
    {
        // BASIC DETAILS
        name: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        password: {
            type: String,
            required: true
        },

        // USER PROFILE
        profile: {
            city: {
                type: String,
                default: "",
                trim: true
            },

            address: {
                type: String,
                default: "",
                trim: true
            },

            diet: {
                type: String,
                enum: ["veg", "jain", "eggetarian", "nonveg"],
                default: "veg"
            },

            allergens: {
                type: [String],
                default: []
            },

            budget: {
                type: Number,
                default: 500,
                min: 0
            }
        }
    },
    {
        timestamps: true
    }
);

const User = mongoose.model("User", userSchema);

module.exports = User;
