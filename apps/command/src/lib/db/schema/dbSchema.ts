import { int, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const usersTable = sqliteTable("users", {
    id: int().primaryKey({ autoIncrement: true }),
    name: text().notNull(),
    age: int().notNull(),
    email: text().notNull().unique(),
    createdAt: int("created_at", { mode: "timestamp" })
        .notNull()
        .default(new Date()),
    updatedAt: int("updated_at", { mode: "timestamp" })
        .notNull()
        .default(new Date()),
});


export const outboxTable = sqliteTable("outbox", {
    id: int().primaryKey({ autoIncrement: true }),
    type: text().notNull(),
    payload: text().notNull(),
    createdAt: int("created_at", { mode: "timestamp" })
        .notNull()
        .default(new Date()),
    updatedAt: int("updated_at", { mode: "timestamp" })
        .notNull()
        .default(new Date()),
});


export const processOutbox = sqliteTable("process_outbox", {
    id: int().primaryKey({ autoIncrement: true }),
    type: text().notNull(),
    payload: text().notNull(),
    createdAt: int("created_at", { mode: "timestamp" })
        .notNull()
        .default(new Date()),
    updatedAt: int("updated_at", { mode: "timestamp" })
        .notNull()
        .default(new Date()),
});
