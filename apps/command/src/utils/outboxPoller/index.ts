import { db } from "@/lib/db/db.js";
import { outboxTable, processOutbox } from "@/lib/db/schema/dbSchema.js";
import { eq } from "drizzle-orm";
import { kafka } from "@/lib/messageBroker/kafka.js";

const BATCH_SIZE = 20;
const POLL_INTERVAL_MS = 3000; // Poll every 3 seconds

export function startOutboxPoller() {
    console.log("🚀 Starting Outbox Poller...");

    setInterval(async () => {
        try {
            await processOutboxBatch();
        } catch (error) {
            console.error("Error processing outbox batch:", error);
        }
    }, POLL_INTERVAL_MS);
}

async function processOutboxBatch() {
    // 1. Fetch pending outbox records
    const pendingEvents = await db
        .select()
        .from(outboxTable)
        .limit(BATCH_SIZE);

    if (pendingEvents.length === 0) return;

    console.log(`Processing ${pendingEvents.length} outbox event(s)...`);

    for (const event of pendingEvents) {
        try {
            // 2. Publish event to Query Service (or Message Broker)
            await publishEvent(event.type, JSON.parse(event.payload));

            // 3. Move from outbox -> process_outbox atomically
            db.transaction((tx) => {
                // Insert into process_outbox
                tx.insert(processOutbox).values({
                    type: event.type,
                    payload: event.payload,
                    createdAt: event.createdAt,
                    updatedAt: new Date(),
                }).run();

                // Delete from outbox
                tx.delete(outboxTable).where(eq(outboxTable.id, event.id)).run();
            });

            console.log(`✅ Event ${event.id} (${event.type}) processed successfully.`);
        } catch (err) {
            console.error(`❌ Failed to process event ${event.id}:`, err);
            // Optionally: add retry count or dead-letter handling here
        }
    }
}

// Example publisher (e.g., HTTP call to your Query service)
async function publishEvent(type: string, payload: any) {
    // e.g. await fetch("http://localhost:4000/events", { ... })
    const producer = kafka.producer();

    await producer.connect();
    await producer.send({
        topic: "write-db-updates",
        messages: [
            { key: type, value: JSON.stringify(payload) },
        ],
    });
    await producer.disconnect();
    console.log(`[Publishing Event] ${type}:`, payload);
}
