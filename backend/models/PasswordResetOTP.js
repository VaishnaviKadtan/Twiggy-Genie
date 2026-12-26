const mongoose = require("mongoose");

const passwordResetOTPSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        otpHash: {
            type: String,
            required: true
        },
        attempts: {
            type: Number,
            default: 0
        },
        expiresAt: {
            type: Date,
            required: true,
            index: { expires: 0 }
        },
        createdAt: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: false
    }
);

module.exports = mongoose.model("PasswordResetOTP", passwordResetOTPSchema);
