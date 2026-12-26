CREATE TABLE `auth_attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`gallery_slug` text NOT NULL,
	`ip_hash` text NOT NULL,
	`succeeded` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `auth_attempts_lookup_idx` ON `auth_attempts` (`gallery_slug`,`ip_hash`,`created_at`);--> statement-breakpoint
CREATE TABLE `download_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`gallery_id` text NOT NULL,
	`scope` text NOT NULL,
	`bytes_sent` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`gallery_id`) REFERENCES `galleries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `download_logs_gallery_idx` ON `download_logs` (`gallery_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `galleries` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`visibility` text DEFAULT 'private' NOT NULL,
	`password_hash` text,
	`password_version` integer DEFAULT 1 NOT NULL,
	`expires_at` integer,
	`allow_downloads` integer DEFAULT true NOT NULL,
	`watermark_enabled` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `galleries_slug_unique` ON `galleries` (`slug`);--> statement-breakpoint
CREATE TABLE `photos` (
	`id` text PRIMARY KEY NOT NULL,
	`gallery_id` text NOT NULL,
	`filename_orig` text NOT NULL,
	`storage_key_orig` text NOT NULL,
	`storage_key_thumb` text NOT NULL,
	`storage_key_preview` text NOT NULL,
	`storage_key_watermark` text,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`bytes_orig` integer NOT NULL,
	`blurhash` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`captured_at` integer,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`gallery_id`) REFERENCES `galleries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `photos_gallery_sort_idx` ON `photos` (`gallery_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `photos_gallery_status_idx` ON `photos` (`gallery_id`,`status`);