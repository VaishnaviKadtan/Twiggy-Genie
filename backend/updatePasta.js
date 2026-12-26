
const mongoose = require("mongoose");
require("dotenv").config();

const Food = require("./models/Food");

async function updatePasta() {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        const updatedFood = await Food.findOneAndUpdate(
            { name: "Pasta" },
            {
                image: "https://media.istockphoto.com/id/857927726/photo/pasta-with-meat-tomato-sauce-and-vegetables.jpg?s=612x612&w=0&k=20&c=1bcoXcBKM7Hb1ASweDx-vcwXEgy-WrCGM71dVP2Cp0w="
            },
            { returnDocument: "after" }
        );

        console.log("Updated Pasta:", updatedFood);

    } catch (error) {
        console.log("Error:", error.message);
    } finally {
        await mongoose.disconnect();
    }
}

updatePasta();
