
const mongoose = require("mongoose");
require("dotenv").config();

const Food = require("./models/Food");

const foods = [
  {
    name: "Pizza",
    description: "Delicious cheesy pizza with fresh toppings.",
    price: 199,
    category: "Pizza",
    image: "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600"
  },
  {
    name: "Burger",
    description: "Fresh burger with crispy patty and cheese.",
    price: 129,
    category: "Burger",
    image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600"
  },
  {
    name: "Pasta",
    description: "Creamy pasta with delicious Italian sauce.",
    price: 159,
    category: "Pasta",
    image: "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?w=600"
  },
  {
    name: "Sandwich",
    description: "Fresh sandwich filled with vegetables and cheese.",
    price: 99,
    category: "Sandwich",
    image: "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=600"
  },
  {
    name: "Biryani",
    description: "Aromatic biryani with flavorful spices.",
    price: 189,
    category: "Biryani",
    image: "https://t4.ftcdn.net/jpg/15/08/17/87/360_F_1508178762_k5jWHLFt0GPNwaa0B1ljcnE2ZDNsIsN6.jpg"
  },
  {
    name: "French Fries",
    description: "Crispy golden french fries.",
    price: 79,
    category: "Snacks",
    image: "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=600"
  }
];

async function seedFoods() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    // Add only foods that do not already exist
    for (const food of foods) {
      const exists = await Food.findOne({ name: food.name });

      if (!exists) {
        await Food.create(food);
        console.log(`${food.name} added successfully`);
      } else {
        console.log(`${food.name} already exists`);
      }
    }

    console.log("Food seeding completed!");
  } catch (error) {
    console.log("Error:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

seedFoods();
