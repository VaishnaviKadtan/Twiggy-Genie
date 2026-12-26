
const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const Restaurant = require("../models/Restaurant");
const Dish = require("../models/Dish");

const datasetPath = path.join(__dirname, "../../dataset");

async function seedDataset() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected!");

    const restaurants = JSON.parse(
      fs.readFileSync(
        path.join(datasetPath, "restaurants.json"),
        "utf8"
      )
    );

    const dishes = JSON.parse(
      fs.readFileSync(
        path.join(datasetPath, "dishes.json"),
        "utf8"
      )
    );

    console.log("Restaurants:", restaurants.length);
    console.log("Dishes:", dishes.length);

    await Restaurant.bulkWrite(
      restaurants.map((restaurant) => ({
        updateOne: {
          filter: { id: restaurant.id },
          update: { $set: restaurant },
          upsert: true
        }
      }))
    );

    await Dish.bulkWrite(
      dishes.map((dish) => ({
        updateOne: {
          filter: { id: dish.id },
          update: { $set: dish },
          upsert: true
        }
      }))
    );

    console.log("Dataset imported successfully!");

    await mongoose.disconnect();
    process.exit(0);

  } catch (error) {
    console.error("Dataset Import Error:", error);
    await mongoose.disconnect();
    process.exit(1);
  }
}

seedDataset();
