# CQRS — Command & Query Responsibility Segregation

A production-style **CQRS microservices monorepo** demonstrating reliable event-driven communication between services using the **Transactional Outbox Pattern** with Apache Kafka and SQLite.

---

## Architecture Overview

```
┌────────────────────────────────────────────────────────────────────────────┐
│                              Client / API Consumer                         │
└──────────────────────────────┬─────────────────────────────────────────────┘
                               │ HTTP
                    ┌──────────▼──────────┐
                    │   Command Service   │  :3000
                    │   (Write / Mutate)  │
                    │                     │
                    │  ┌───────────────┐  │
                    │  │  SQLite (W)   │  │
                    │  │  users        │  │
                    │  │  outbox       │  │
                    │  │  process_outbox│ │
                    │  └───────┬───────┘  │
                    │          │ Outbox    │
                    │  ┌───────▼───────┐  │
                    │  │ OutboxPoller  │  │
                    │  └───────┬───────┘  │
                    └──────────┼──────────┘
                               │ Kafka Topic: write-db-updates
                    ┌──────────▼──────────┐
                    │   Apache Kafka      │
                    └──────────┬──────────┘
                               │
                    ┌──────────▼──────────┐
                    │    Query Service    │  :3001
                    │   (Read / Project)  │
                    │                     │
                    │  ┌───────────────┐  │
                    │  │ KafkaConsumer │  │
                    │  └───────┬───────┘  │
                    │          │           │
                    │  ┌───────▼───────┐  │
                    │  │  SQLite (R)   │  │
                    │  │ process_outbox│  │
                    │  └───────────────┘  │
                    └─────────────────────┘
```

### Key Patterns

| Pattern | Description |
|---|---|
| **CQRS** | Separate **Command** (write) and **Query** (read) services with independent databases |
| **Transactional Outbox** | Mutations and outbox events are written atomically in a single DB transaction — guarantees no lost events even if Kafka is down |
| **Event-Driven Sync** | The outbox poller publishes events to Kafka; the query service consumes them to keep its read model up to date |

---

## Project Structure

```
CQRS/
├── apps/
│   ├── command/          # Write service (Express + SQLite + Outbox Poller)
│   ├── query/            # Read service (Express + SQLite + Kafka Consumer)
│   └── infra/            # Docker Compose (Kafka + Zookeeper) + Kafka admin setup
├── packages/
│   ├── typescript-config/ # Shared tsconfig base
│   ├── eslint-config/     # Shared ESLint config
│   └── ui/                # Shared UI package (optional)
├── turbo.json            # Turborepo pipeline config
└── package.json          # Root workspace + shared dependencies
```

---

## Services

### Command Service (`apps/command`) — Port 3000

The write-side of the system. All mutations go through here.

**Responsibilities:**
- Accept user CRUD operations via REST API
- Write to its own SQLite database (`writedb.sqlite`) transactionally
- Atomically write an outbox event alongside each mutation
- Run the **Outbox Poller** (every 3s) to publish pending events to Kafka and mark them as processed

**Database Tables:**

| Table | Purpose |
|---|---|
| `users` | Source of truth for user data |
| `outbox` | Pending events waiting to be published to Kafka |
| `process_outbox` | Events successfully published (audit log) |

**API Endpoints:**

| Method | Path | Description |
|---|---|---|
| `GET` | `/` | Health check |
| `POST` | `/users` | Create a new user |
| `PUT` | `/users/:id` | Update an existing user |
| `DELETE` | `/users/:id` | Delete a user |

**Example — Create User:**
```bash
curl -X POST http://localhost:3000/users \
  -H "Content-Type: application/json" \
  -d '{"name": "Alice", "age": 30, "email": "alice@example.com"}'
```

---

### Query Service (`apps/query`) — Port 3001

The read-side of the system. Stays up to date by consuming Kafka events.

**Responsibilities:**
- Subscribe to the `write-db-updates` Kafka topic
- Persist incoming events into its own SQLite database (`readdb.sqlite`)
- Serve read queries from the projected read model

**API Endpoints:**

| Method | Path | Description |
|---|---|---|
| `GET` | `/` | Health check |
| `GET` | `/users` | Fetch all processed user events |

---

### Infra (`apps/infra`)

Docker Compose setup for the Kafka + Zookeeper cluster and a one-time Kafka topic admin script.

**Services started:**
- **Zookeeper** — Port `2181`
- **Kafka** — Port `9092` (Confluent Platform 7.4.0)

---

## Getting Started

### Prerequisites

- **Node.js** >= 18
- **npm** >= 11
- **Docker** and **Docker Compose**

### 1. Clone & Install Dependencies

```bash
git clone <repo-url>
cd CQRS
npm install
```

### 2. Start Kafka Infrastructure

```bash
cd apps/infra
npm run up
```

Wait for Kafka to be healthy, then create the required topic:

```bash
npm run kafka:setup
```

> This creates the `write-db-updates` topic with 1 partition.

### 3. Configure Environment Variables

Both services use a `.env` file. Copy the example:

```bash
# Command service
cp apps/command/.env.example apps/command/.env

# Query service
cp apps/query/.env.example apps/query/.env
```

**`apps/command/.env`**
```env
DB_FILE_NAME=writedb.sqlite
```

**`apps/query/.env`**
```env
DB_FILE_NAME=readdb.sqlite
```

### 4. Run Database Migrations

```bash
# Command service
cd apps/command
npx drizzle-kit migrate

# Query service
cd ../query
npx drizzle-kit migrate
```

### 5. Start All Services

From the project root, start both services simultaneously using Turborepo:

```bash
npm run dev
```

Or run each individually:

```bash
# Terminal 1 — Command service
cd apps/command && npm run dev

# Terminal 2 — Query service
cd apps/query && npm run dev
```

---

## Event Flow (Step by Step)

1. **Client** sends `POST /users` to the **Command Service**
2. **Command Service** opens a SQLite transaction:
   - Inserts user into `users` table
   - Inserts a `USER_CREATED` event into the `outbox` table
   - Commits both atomically
3. **Outbox Poller** (runs every 3 seconds) picks up the pending outbox event:
   - Publishes the event to the Kafka topic `write-db-updates` (key = event type, value = payload JSON)
   - Moves the event from `outbox` → `process_outbox` and deletes it from `outbox` atomically
4. **Kafka** routes the message to the **Query Service** consumer
5. **Query Service** receives the message, reads the event type from the message key, and inserts a record into its `process_outbox` table
6. **Client** can now query `GET /users` on the **Query Service** to see the read-projected data

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Runtime** | Node.js >= 18 |
| **Language** | TypeScript (ESM, `nodenext` module resolution) |
| **Framework** | Express 5 |
| **ORM** | Drizzle ORM |
| **Database** | SQLite (via Node.js built-in `node:sqlite`) |
| **Message Broker** | Apache Kafka (KafkaJS v2) |
| **Infrastructure** | Docker Compose, Confluent Platform 7.4.0 |
| **Monorepo** | Turborepo + npm workspaces |

---

## Development Scripts

### Root (Turborepo)

| Command | Description |
|---|---|
| `npm run dev` | Start all services in watch mode |
| `npm run build` | Build all packages |
| `npm run format` | Format all `.ts`, `.tsx`, `.md` files with Prettier |
| `npm run check-types` | Run TypeScript type checks across all packages |

### Infrastructure (`apps/infra`)

| Command | Description |
|---|---|
| `npm run up` | Start Kafka + Zookeeper with Docker Compose |
| `npm run down` | Stop containers |
| `npm run down:volumes` | Stop containers and remove volumes |
| `npm run down:all` | Stop containers, remove volumes, and remove orphans |
| `npm run kafka:setup` | Create the `write-db-updates` Kafka topic |

### Command & Query Services

| Command | Description |
|---|---|
| `npm run dev` | Start in watch mode with `tsx` |
| `npm run build` | Compile TypeScript to `./dist` |
| `npm run start` | Run compiled output from `./dist` |
| `npx drizzle-kit studio` | Open Drizzle Studio GUI for the database |

---

## Why This Architecture?

### The Problem with Direct Kafka Publishing

Without the Outbox Pattern, publishing to Kafka directly inside a request handler creates a **dual-write problem**:

```
// ❌ UNSAFE — what if Kafka is down after the DB write?
await db.insert(users).values(user);     // Success
await kafka.producer().send(...);         // Fails! User created but event lost.
```

### The Outbox Pattern Solution

By writing the event to the **same database transaction** as the user mutation, we guarantee atomicity:

```
// ✅ SAFE — both succeed or both fail
db.transaction((tx) => {
  tx.insert(usersTable).values(user);     // Write user
  tx.insert(outboxTable).values(event);   // Write event atomically
});
// Outbox poller reliably publishes the event later
```

The outbox poller then publishes asynchronously — if Kafka is temporarily down, events simply accumulate in the `outbox` table and will be published once Kafka recovers.
