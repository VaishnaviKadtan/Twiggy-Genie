const express = require("express");
const router = express.Router();

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");

const User = require("../models/User");
const PasswordResetOTP = require("../models/PasswordResetOTP");
const authMiddleware = require("../middleware/authMiddleware");

const normalizeEmail = (email) => String(email || "").toLowerCase().trim();

const createMailTransporter = () => {
    const emailUser = process.env.EMAIL_USER;
    const emailAppPassword = process.env.EMAIL_APP_PASSWORD;

    if (!emailUser || !emailAppPassword) {
        return null;
    }

    return nodemailer.createTransport({
        host: process.env.SMTP_HOST || "smtp.gmail.com",
        port: Number(process.env.SMTP_PORT || 465),
        secure: String(process.env.SMTP_SECURE || "true") === "true",
        auth: {
            user: emailUser,
            pass: emailAppPassword
        }
    });
};

// SIGNUP
router.post("/signup", async (req, res) => {
    try {
        const { name, email, password, profile } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                message: "All fields are required"
            });
        }

        if (String(password).length < 6) {
            return res.status(400).json({
                message: "Password must be at least 6 characters"
            });
        }

        const normalizedEmail = normalizeEmail(email);
        const existingUser = await User.findOne({ email: normalizedEmail });

        if (existingUser) {
            return res.status(409).json({
                message: "Email already registered"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = new User({
            name: String(name).trim(),
            email: normalizedEmail,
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

        return res.status(201).json({
            message: "Signup successful!",
            user: {
                id: newUser._id,
                name: newUser.name,
                email: newUser.email,
                profile: newUser.profile
            }
        });
    } catch (error) {
        return res.status(500).json({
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
            email: normalizeEmail(email)
        });

        if (!user) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        if (!process.env.JWT_SECRET) {
            return res.status(500).json({
                message: "JWT_SECRET is not configured"
            });
        }

        const token = jwt.sign(
            { userId: user._id },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        return res.status(200).json({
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
        return res.status(500).json({
            message: "Login failed",
            error: error.message
        });
    }
});

// FORGOT PASSWORD - SEND OTP
router.post("/forgot-password", async (req, res) => {
    try {
        const email = normalizeEmail(req.body.email);

        if (!email) {
            return res.status(400).json({
                message: "Email is required"
            });
        }

        const transporter = createMailTransporter();

        if (!transporter) {
            return res.status(503).json({
                message: "Email service is not configured. Add EMAIL_USER and EMAIL_APP_PASSWORD to backend/.env."
            });
        }

        const user = await User.findOne({ email });

        // Do not reveal whether an email address has an account.
        if (!user) {
            return res.status(200).json({
                message: "If this email is registered, a password reset OTP will be sent."
            });
        }

        const existingOTP = await PasswordResetOTP.findOne({ email });
        const now = Date.now();

        if (
            existingOTP &&
            existingOTP.expiresAt.getTime() > now &&
            existingOTP.createdAt.getTime() > now - 60 * 1000
        ) {
            return res.status(429).json({
                message: "Please wait 60 seconds before requesting another OTP."
            });
        }

        const otp = crypto.randomInt(100000, 1000000).toString();
        const otpHash = await bcrypt.hash(otp, 10);
        const expiresAt = new Date(now + 5 * 60 * 1000);

        await PasswordResetOTP.findOneAndUpdate(
            { email },
            {
                $set: {
                    email,
                    otpHash,
                    attempts: 0,
                    expiresAt,
                    createdAt: new Date(now)
                }
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        try {
            await transporter.sendMail({
                from: process.env.EMAIL_USER,
                to: email,
                subject: "Twiggy Genie - Password Reset OTP",
                text: `Your Twiggy Genie password reset OTP is ${otp}. It is valid for 5 minutes. Do not share this code with anyone.`,
                html: `
                    <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px">
                        <h2>Twiggy Genie Password Reset</h2>
                        <p>Use this OTP to reset your password:</p>
                        <h1 style="letter-spacing:8px">${otp}</h1>
                        <p>This OTP expires in 5 minutes.</p>
                        <p>Do not share this code with anyone.</p>
                    </div>
                `
            });
        } catch (mailError) {
            await PasswordResetOTP.deleteOne({ email });
            console.error("Password reset email failed:", mailError.message);

            return res.status(502).json({
                message: "Unable to send OTP email. Check your Gmail SMTP configuration."
            });
        }

        return res.status(200).json({
            message: "If this email is registered, a password reset OTP will be sent. Please check your inbox."
        });
    } catch (error) {
        console.error("Forgot password error:", error.message);
        return res.status(500).json({
            message: "Could not process password reset request"
        });
    }
});

// RESET PASSWORD - VERIFY OTP AND SAVE NEW PASSWORD
router.post("/reset-password", async (req, res) => {
    try {
        const email = normalizeEmail(req.body.email);
        const otp = String(req.body.otp || "").trim();
        const newPassword = String(req.body.newPassword || "");

        if (!email || !otp || !newPassword) {
            return res.status(400).json({
                message: "Email, OTP and newPassword are required"
            });
        }

        if (!/^\d{6}$/.test(otp)) {
            return res.status(400).json({
                message: "OTP must be a 6-digit number"
            });
        }

        if (newPassword.length < 6) {
            return res.status(400).json({
                message: "New password must be at least 6 characters"
            });
        }

        const resetRecord = await PasswordResetOTP.findOne({ email });

        if (!resetRecord || resetRecord.expiresAt.getTime() <= Date.now()) {
            if (resetRecord) {
                await PasswordResetOTP.deleteOne({ email });
            }

            return res.status(400).json({
                message: "OTP is invalid or expired. Request a new OTP."
            });
        }

        if (resetRecord.attempts >= 5) {
            await PasswordResetOTP.deleteOne({ email });

            return res.status(429).json({
                message: "Too many incorrect OTP attempts. Request a new OTP."
            });
        }

        const isOTPValid = await bcrypt.compare(otp, resetRecord.otpHash);

        if (!isOTPValid) {
            resetRecord.attempts += 1;
            await resetRecord.save();

            if (resetRecord.attempts >= 5) {
                await PasswordResetOTP.deleteOne({ email });
                return res.status(429).json({
                    message: "Too many incorrect OTP attempts. Request a new OTP."
                });
            }

            return res.status(400).json({
                message: "Invalid OTP",
                remainingAttempts: 5 - resetRecord.attempts
            });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        const user = await User.findOneAndUpdate(
            { email },
            { $set: { password: hashedPassword } },
            { new: true }
        );

        await PasswordResetOTP.deleteOne({ email });

        if (!user) {
            return res.status(400).json({
                message: "Unable to reset password. Request a new OTP."
            });
        }

        return res.status(200).json({
            message: "Password reset successful! Please login with your new password."
        });
    } catch (error) {
        console.error("Reset password error:", error.message);
        return res.status(500).json({
            message: "Password reset failed"
        });
    }
});

// GET PROFILE
router.get("/profile", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId).select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        return res.status(200).json({ user });
    } catch (error) {
        return res.status(500).json({
            message: "Error fetching profile"
        });
    }
});

// UPDATE PROFILE
router.patch("/profile", authMiddleware, async (req, res) => {
    try {
        const { city, address, diet, allergens, budget } = req.body;

        const allowedDiets = ["veg", "jain", "eggetarian", "nonveg"];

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

        if (city !== undefined) updateFields["profile.city"] = city.trim();
        if (address !== undefined) updateFields["profile.address"] = address.trim();
        if (diet !== undefined) updateFields["profile.diet"] = diet;
        if (allergens !== undefined) updateFields["profile.allergens"] = allergens;
        if (budget !== undefined) updateFields["profile.budget"] = Number(budget);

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

        return res.status(200).json({
            message: "Profile updated successfully!",
            user
        });
    } catch (error) {
        return res.status(500).json({
            message: "Profile update failed"
        });
    }
});

module.exports = router;
