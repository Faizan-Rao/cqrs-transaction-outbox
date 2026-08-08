import "dotenv/config";
import express from "express";
import { eq } from "drizzle-orm";
import { startOutboxPoller } from "@/utils/outboxPoller/index.js";
import { db } from "@/lib/db/db.js";
import { outboxTable, usersTable } from "@/lib/db/schema/dbSchema.js";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get("/", (req, res) => {
    res.status(200).send("Healthy");
});

// Create User (with Outbox Event in Transaction)
app.post("/users", (req, res) => {
    const { name, age, email } = req.body;

    if (!name || age === undefined || !email) {
        res.status(400).json({ error: "name, age, and email are required" });
        return;
    }

    try {
        const createdUser = db.transaction((tx) => {
            const newUser = tx
                .insert(usersTable)
                .values({ name, age, email })
                .returning()
                .get();

            tx.insert(outboxTable).values({
                type: "USER_CREATED",
                payload: JSON.stringify(newUser),
                createdAt: new Date(),
                updatedAt: new Date(),
            }).run();

            return newUser;
        });

        res.status(201).json({ message: "User created successfully", user: createdUser });
    } catch (error: any) {
        console.error("Failed to create user:", error);
        res.status(500).json({ error: error.message || "Internal server error" });
    }
});



// Update User (with Outbox Event in Transaction)
app.put("/users/:id", (req, res) => {
    const id = Number(req.params.id);
    const { name, age, email } = req.body;

    try {
        const updatedUser = db.transaction((tx) => {
            const existing = tx.select().from(usersTable).where(eq(usersTable.id, id)).get();
            if (!existing) return null;

            const updated = tx
                .update(usersTable)
                .set({
                    ...(name !== undefined && { name }),
                    ...(age !== undefined && { age }),
                    ...(email !== undefined && { email }),
                    updatedAt: new Date(),
                })
                .where(eq(usersTable.id, id))
                .returning()
                .get();

            tx.insert(outboxTable).values({
                type: "USER_UPDATED",
                payload: JSON.stringify(updated),
                createdAt: new Date(),
                updatedAt: new Date(),
            }).run();

            return updated;
        });

        if (!updatedUser) {
            res.status(404).json({ error: "User not found" });
            return;
        }

        res.status(200).json({ message: "User updated successfully", user: updatedUser });
    } catch (error: any) {
        console.error("Failed to update user:", error);
        res.status(500).json({ error: error.message || "Internal server error" });
    }
});

// Delete User (with Outbox Event in Transaction)
app.delete("/users/:id", (req, res) => {
    const id = Number(req.params.id);

    try {
        const deletedUser = db.transaction((tx) => {
            const existing = tx.select().from(usersTable).where(eq(usersTable.id, id)).get();
            if (!existing) return null;

            tx.delete(usersTable).where(eq(usersTable.id, id)).run();

            tx.insert(outboxTable).values({
                type: "USER_DELETED",
                payload: JSON.stringify({ id }),
                createdAt: new Date(),
                updatedAt: new Date(),
            }).run();

            return existing;
        });

        if (!deletedUser) {
            res.status(404).json({ error: "User not found" });
            return;
        }

        res.status(200).json({ message: "User deleted successfully", user: deletedUser });
    } catch (error: any) {
        console.error("Failed to delete user:", error);
        res.status(500).json({ error: error.message || "Internal server error" });
    }
});

app.listen(PORT, () => {
    console.log(`Server started on port http://localhost:${PORT}`);
    startOutboxPoller();
});
