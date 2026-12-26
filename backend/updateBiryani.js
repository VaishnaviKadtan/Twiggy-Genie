
const mongoose = require("mongoose");
require("dotenv").config();

const Food = require("./models/Food");

async function updateBiryani() {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        const updatedFood = await Food.findOneAndUpdate(
            { name: "Biryani" },
            {
                image: "https://t4.ftcdn.net/jpg/15/08/17/87/360_F_1508178762_k5jWHLFt0GPNwaa0B1ljcnE2ZDNsIsN6.jpg"
            },
            { new: true }
        );

        console.log("Updated Biryani:", updatedFood);

    } catch (error) {
        console.log("Error:", error.message);
    } finally {
        await mongoose.disconnect();
    }
}

updateBiryani();
