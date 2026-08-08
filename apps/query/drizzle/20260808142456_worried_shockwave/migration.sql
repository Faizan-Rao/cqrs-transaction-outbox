CREATE TABLE `outbox` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`type` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` integer DEFAULT 1786199097 NOT NULL,
	`updated_at` integer DEFAULT 1786199097 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `process_outbox` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`type` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` integer DEFAULT 1786199097 NOT NULL,
	`updated_at` integer DEFAULT 1786199097 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`name` text NOT NULL,
	`age` integer NOT NULL,
	`email` text NOT NULL UNIQUE,
	`created_at` integer DEFAULT 1786199097 NOT NULL,
	`updated_at` integer DEFAULT 1786199097 NOT NULL
);
