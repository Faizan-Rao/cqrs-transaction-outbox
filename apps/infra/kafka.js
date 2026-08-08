import { Kafka } from "kafkajs";

export const kafka = new Kafka({
    clientId: "admin-client",
    brokers: ["192.168.0.218:9092"],
});

