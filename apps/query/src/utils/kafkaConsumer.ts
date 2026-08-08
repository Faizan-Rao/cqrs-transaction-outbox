import { kafka } from "@/lib/messageBroker/kafka.js";
import { db } from "@/lib/db/db.js";
import { processOutbox } from "@/lib/db/schema/dbSchema.js";

export async function startKafkaConsumer() {
    console.log("🚀 Starting Kafka Consumer...");

    const consumer = kafka.consumer({ groupId: "query-service" });

    try {
        await consumer.connect();
        await consumer.subscribe({ topic: "write-db-updates", fromBeginning: true });

        await consumer.run({
            eachMessage: async ({ topic, partition, message }) => {
                const value = message.value?.toString();
                const eventType = message.key?.toString();

                if (value) {
                    console.log(`[Received Message] topic:${topic} partition:${partition} key:${eventType} value:${value}`);
                    const parsedValue = JSON.parse(value);
                    console.log(`[Parsed Value]`, parsedValue);

                    const typeToInsert = eventType || parsedValue.type || "UNKNOWN_EVENT";

                    db.transaction((tx) => {
                        console.log("[Transaction Started]");

                        tx.insert(processOutbox).values({
                            type: typeToInsert,
                            payload: JSON.stringify(parsedValue),
                            createdAt: new Date(),
                            updatedAt: new Date(),
                        }).run();

                        console.log("[Transaction Committed]");
                    });
                }
            },
        });
    } catch (error) {
        console.error("Error in Kafka Consumer:", error);
    }
}

