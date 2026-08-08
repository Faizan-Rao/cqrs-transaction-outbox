import "dotenv/config";
import express from "express";
import { db } from "@/lib/db/db.js";
import { processOutbox } from "@/lib/db/schema/dbSchema.js";
import { startKafkaConsumer } from "@/utils/kafkaConsumer.js";

const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.json());

app.get("/", (req, res) => {
    res.status(200).send("Healthy");
});

app.get("/users", async (req, res) => {

    try {
        const users = await db.select().from(processOutbox);
        res.json(users);
    } catch (error) {
        console.error("Error fetching users:", error);
        res.status(500).json({ error: "Internal server error" });
    }

})

app.listen(PORT, () => {
    console.log(`Server started on port http://localhost:${PORT}`);
    startKafkaConsumer();
});


