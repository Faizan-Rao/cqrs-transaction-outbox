import { kafka } from "./kafka.js";

async function init() {
    const admin = kafka.admin();
    console.log("Admin connecting...");
    admin.connect();
    console.log("Adming Connection Success...");

    console.log("Creating Topic [write-db-updates]");
    await admin.createTopics({
        topics: [
            {
                topic: "write-db-updates",
                numPartitions: 1,
            },
        ],
    });
    console.log("Topic Created Success [write-db-updates]");

    console.log("Disconnecting Admin..");
    await admin.disconnect();
}

init().catch((err) => {
    console.error("Error in init:", err);
    process.exit(1);
});