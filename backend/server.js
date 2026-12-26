
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();

// IMPORT ROUTES
const foodRoutes = require("./routes/foodRoutes");
const orderRoutes = require("./routes/orderRoutes");
const authRoutes = require("./routes/authRoutes");
const aiRoutes = require("./routes/aiRoutes");
const restaurantRoutes = require("./routes/restaurantRoutes");
const evalRoutes = require("./routes/evalRoutes");
const cartRoutes = require("./routes/cartRoutes");
const genieOrderRoutes = require("./routes/genieOrderRoutes");
const genieRoutes = require("./routes/genieRoutes");
const mcpRoutes = require("./mcpRoutes");

const app = express();

// MIDDLEWARE
// TEMPORARY REQUEST DEBUG LOG
app.use((req, res, next) => {
  console.log("REQUEST RECEIVED:", req.method, req.originalUrl);
  next();
});

app.use(cors());
app.use(express.json());

// API ROUTES
app.use("/api/foods", foodRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/restaurants", restaurantRoutes);
app.use("/api/eval", evalRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/genie-orders", genieOrderRoutes);
app.use("/api/genie", genieRoutes);

// MCP ROUTE
app.use("/mcp", mcpRoutes);

// MONGODB CONNECTION
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB Connected Successfully!");
  })
  .catch((error) => {
    console.log("MongoDB Connection Error:", error.message);
  });

// TEST API
app.get("/", (req, res) => {
  res.send("Welcome to Twiggy Genie API!");
});

// SERVER
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
